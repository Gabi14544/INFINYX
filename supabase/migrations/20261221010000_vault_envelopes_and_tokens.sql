-- Dedicated protected table for v3 master key envelopes (out of JWT user_metadata)
-- and short-lived server-verified authorization tokens (replacing plaintext password cache in RAM).

create table public.vault_envelopes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  version smallint not null default 3 check (version = 3),
  primary_wrap text not null check (primary_wrap ~ '^[a-f0-9]{64}\.[a-f0-9]{24}\.[a-f0-9]{96}$'),
  recovery_wrap text not null check (recovery_wrap ~ '^[a-f0-9]{64}\.[a-f0-9]{24}\.[a-f0-9]{96}$'),
  revision integer not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now()
);

alter table public.vault_envelopes enable row level security;
revoke all on public.vault_envelopes from public, anon, authenticated;
grant select on public.vault_envelopes to authenticated;
grant all on public.vault_envelopes to service_role;

create policy vault_envelopes_read on public.vault_envelopes
  for select to authenticated using (user_id = auth.uid());
create policy require_factor on public.vault_envelopes
  as restrictive for select to authenticated using ((select public.vault_factor_ok()));

create function public.save_vault_envelope(
  p_expected_revision integer,
  p_primary text,
  p_recovery text
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_rev integer;
  v_pat text := '^[a-f0-9]{64}\.[a-f0-9]{24}\.[a-f0-9]{96}$';
begin
  if v_user is null or not public.vault_factor_ok() then
    raise insufficient_privilege using message = 'Second factor required';
  end if;
  if p_primary is null or p_recovery is null or p_primary !~ v_pat or p_recovery !~ v_pat then
    raise exception 'Invalid envelope';
  end if;
  if p_expected_revision = 0 then
    insert into public.vault_envelopes(user_id, primary_wrap, recovery_wrap, revision)
    values (v_user, p_primary, p_recovery, 1)
    on conflict (user_id) do nothing
    returning revision into v_rev;
    if v_rev is null then raise exception 'Envelope revision conflict'; end if;
    return v_rev;
  end if;
  update public.vault_envelopes
    set primary_wrap = p_primary, recovery_wrap = p_recovery, revision = revision + 1, updated_at = now()
    where user_id = v_user and revision = p_expected_revision
    returning revision into v_rev;
  if not found then raise exception 'Envelope revision conflict'; end if;
  return v_rev;
end $$;

revoke all on function public.save_vault_envelope(integer, text, text) from public, anon;
grant execute on function public.save_vault_envelope(integer, text, text) to authenticated;

create table public.vault_auth_tokens (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index vault_auth_tokens_user_idx on public.vault_auth_tokens(user_id, expires_at);
alter table public.vault_auth_tokens enable row level security;
revoke all on public.vault_auth_tokens from public, anon, authenticated;
grant all on public.vault_auth_tokens to service_role;

create function public.issue_vault_auth_token(
  p_user_id uuid,
  p_token_hash text,
  p_ttl_seconds integer default 600
) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_expires timestamptz := now() + make_interval(secs => greatest(60, least(p_ttl_seconds, 900)));
begin
  delete from public.vault_auth_tokens where user_id = p_user_id and expires_at <= now();
  delete from public.vault_auth_tokens where token_hash in (
    select token_hash from public.vault_auth_tokens
    where user_id = p_user_id order by created_at desc offset 9
  );
  insert into public.vault_auth_tokens(token_hash, user_id, expires_at)
  values (p_token_hash, p_user_id, v_expires);
  return v_expires;
end $$;

create function public.validate_vault_auth_token(p_user_id uuid, p_token_hash text)
returns boolean language sql security definer set search_path = '' as $$
  select exists (
    select 1 from public.vault_auth_tokens
    where user_id = p_user_id and token_hash = p_token_hash and expires_at > now()
  );
$$;

create function public.revoke_vault_auth_tokens(p_user_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.vault_auth_tokens where user_id = p_user_id;
$$;

revoke all on function
  public.issue_vault_auth_token(uuid, text, integer),
  public.validate_vault_auth_token(uuid, text),
  public.revoke_vault_auth_tokens(uuid)
from public, anon, authenticated;

grant execute on function
  public.issue_vault_auth_token(uuid, text, integer),
  public.validate_vault_auth_token(uuid, text),
  public.revoke_vault_auth_tokens(uuid)
to service_role;
