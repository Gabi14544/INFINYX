-- Security remediation v3: finite default quota (500 MiB), document cap, strict UUID path,
-- separated status/secret rate limits and exponential failure backoff.

update public.profiles set quota_bytes = 524288000 where quota_bytes is null;
alter table public.profiles
  alter column quota_bytes set default 524288000,
  alter column quota_bytes set not null;

create or replace function public.quota_allows(bytes bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare quota bigint;
begin
  if not public.vault_factor_ok() then return false; end if;
  select quota_bytes into quota from public.profiles where id = auth.uid() for update;
  if not found or quota is null then return false; end if;
  return bytes is not null and bytes > 0 and public.vault_usage() + bytes <= quota;
end $$;

drop policy if exists vault_quota on storage.objects;
create policy vault_quota on storage.objects as restrictive for insert to authenticated
  with check(
    bucket_id <> 'vault_files'
    or public.quota_allows(coalesce((metadata->>'size')::bigint, 1))
  );

create or replace function public.commit_vault_version(
  p_document_id uuid,
  p_version_number integer,
  p_storage_path text,
  p_iv text,
  p_metadata text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_owner uuid;
  v_deleting boolean;
  v_expected integer;
  v_id uuid;
  v_uuid text := '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_document_id::text, 0));
  select user_id, deleting into v_owner, v_deleting from public.documents where id = p_document_id for update;
  if found and (v_owner <> v_user or v_deleting) then raise exception 'Document unavailable'; end if;
  if not found then
    perform pg_advisory_xact_lock(hashtextextended(v_user::text, 1));
    if (select count(*) from public.documents where user_id = v_user) >= 1000 then
      raise exception 'Document limit reached';
    end if;
  end if;
  if p_storage_path !~ ('^' || v_user::text || '/' || p_document_id::text || '/' || v_uuid || '\.enc$') then
    raise exception 'Invalid path';
  end if;
  if not exists (
    select 1 from storage.objects where bucket_id = 'vault_files' and name = p_storage_path and owner_id = v_user::text
  ) then
    raise exception 'Upload not found';
  end if;
  perform 1 from public.profiles where id = v_user and public.vault_usage() <= quota_bytes for update;
  if not found then raise exception 'Quota exceeded'; end if;
  select coalesce(max(version_number), 0) + 1 into v_expected from public.document_versions where document_id = p_document_id;
  if p_version_number <> v_expected or v_expected > 3 then
    raise exception 'Version conflict: refresh and retry';
  end if;
  insert into public.documents(id, user_id) values (p_document_id, v_user)
    on conflict (id) do update set updated_at = now();
  insert into public.document_versions(document_id, version_number, storage_path, iv, encrypted_metadata)
    values (p_document_id, p_version_number, p_storage_path, p_iv, p_metadata)
    returning id into v_id;
  insert into public.audit_logs(user_id, document_id, action, details)
    values (v_user, p_document_id, 'UPLOAD', jsonb_build_object('version_id', v_id, 'version_number', p_version_number));
  return v_id;
end $$;

alter table public.vault_rate_limits
  add column status_window_start timestamptz not null default now(),
  add column status_attempts integer not null default 0,
  add column failed_attempts integer not null default 0,
  add column locked_until timestamptz;

create or replace function public.reserve_vault_attempt(p_user_id uuid, p_kind text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_attempts integer;
  v_locked timestamptz;
begin
  if p_kind = 'status' then
    insert into public.vault_rate_limits as r(user_id, attempts, status_attempts, status_window_start)
    values (p_user_id, 0, 1, now())
    on conflict (user_id) do update set
      status_attempts = case when r.status_window_start < now() - interval '1 minute' then 1 else r.status_attempts + 1 end,
      status_window_start = case when r.status_window_start < now() - interval '1 minute' then now() else r.status_window_start end
    returning status_attempts into v_attempts;
    return v_attempts <= 60;
  end if;
  insert into public.vault_rate_limits as r(user_id, attempts, window_start)
  values (p_user_id, 1, now())
  on conflict (user_id) do update set
    attempts = case when r.window_start < now() - interval '1 minute' then 1 else r.attempts + 1 end,
    window_start = case when r.window_start < now() - interval '1 minute' then now() else r.window_start end
  returning attempts, locked_until into v_attempts, v_locked;
  return (v_locked is null or v_locked <= now()) and v_attempts <= 30;
end $$;

create or replace function public.reserve_vault_attempt(p_user_id uuid)
returns boolean language sql security definer set search_path = '' as $$
  select public.reserve_vault_attempt(p_user_id, 'secret');
$$;

create or replace function public.record_vault_failure(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_failed integer;
begin
  insert into public.vault_rate_limits as r(user_id, attempts, failed_attempts)
  values (p_user_id, 0, 1)
  on conflict (user_id) do update set failed_attempts = r.failed_attempts + 1
  returning failed_attempts into v_failed;
  if v_failed >= 5 then
    update public.vault_rate_limits set locked_until = now() + (
      case
        when v_failed = 5 then interval '1 minute'
        when v_failed = 6 then interval '5 minutes'
        when v_failed = 7 then interval '15 minutes'
        else interval '60 minutes'
      end
    ) where user_id = p_user_id;
  end if;
end $$;

create or replace function public.reset_vault_failures(p_user_id uuid)
returns void language sql security definer set search_path = '' as $$
  update public.vault_rate_limits set failed_attempts = 0, locked_until = null where user_id = p_user_id;
$$;

revoke all on function
  public.reserve_vault_attempt(uuid, text),
  public.record_vault_failure(uuid),
  public.reset_vault_failures(uuid)
from public, anon, authenticated;

grant execute on function
  public.reserve_vault_attempt(uuid, text),
  public.record_vault_failure(uuid),
  public.reset_vault_failures(uuid)
to service_role;
