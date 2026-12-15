alter table public.profiles add column quota_bytes bigint check(quota_bytes>0);
create function public.vault_usage() returns bigint language sql security definer set search_path='' as $$
 select coalesce(sum((metadata->>'size')::bigint),0)::bigint from storage.objects
 where bucket_id='vault_files' and owner_id=auth.uid()::text and public.vault_factor_ok()
$$;
create function public.quota_allows(bytes bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare quota bigint;
begin
 if not public.vault_factor_ok() then return false; end if;
 select quota_bytes into quota from public.profiles where id=auth.uid() for update;
 if not found then return false; end if;
 return quota is null or (bytes is not null and bytes>0 and public.vault_usage()+bytes<=quota);
end $$;
create policy vault_quota on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'vault_files' or public.quota_allows((metadata->>'size')::bigint));
create function public.vault_sessions() returns table(started timestamptz,expires timestamptz)
language sql stable security definer set search_path='' as $$
 select created_at,not_after from auth.sessions
 where user_id=auth.uid() and public.vault_factor_ok() and (not_after is null or not_after>now())
 order by created_at desc limit 50
$$;
revoke all on function public.vault_sessions(), public.quota_allows(bigint), public.vault_usage() from public,anon;
grant execute on function public.vault_sessions(), public.quota_allows(bigint), public.vault_usage() to authenticated;
create function public.unlinked_vault_objects() returns table(path text,uploaded_at timestamptz)
language sql stable security definer set search_path='' as $$
 select o.name,o.created_at from storage.objects o where bucket_id='vault_files'
 and o.created_at<now()-interval '48 hours'
 and not exists(select 1 from public.document_versions v where v.storage_path=o.name)
 order by o.created_at limit 500
$$;
revoke all on function public.unlinked_vault_objects() from public,anon,authenticated;
grant execute on function public.unlinked_vault_objects() to service_role;
