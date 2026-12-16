create function public.vault_factor_ok() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (coalesce(auth.jwt()->>'aal','')='aal2' or not exists(
 select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified'))
$$;
revoke all on function public.vault_factor_ok() from public,anon;
grant execute on function public.vault_factor_ok() to authenticated;
create policy require_factor on public.profiles as restrictive for select to authenticated using((select public.vault_factor_ok()));
create policy require_factor on public.documents as restrictive for select to authenticated using((select public.vault_factor_ok()));
create policy require_factor on public.document_versions as restrictive for select to authenticated using((select public.vault_factor_ok()));
create policy require_factor on public.audit_logs as restrictive for select to authenticated using((select public.vault_factor_ok()));
create policy require_vault_factor on storage.objects as restrictive for insert to authenticated
 with check(bucket_id<>'vault_files' or (select public.vault_factor_ok()));
create function public.require_vault_factor() returns trigger language plpgsql set search_path='' as $$
begin
 if auth.uid() is not null and not public.vault_factor_ok() then raise insufficient_privilege using message='Second factor required'; end if;
 return new;
end $$;
create trigger require_factor before update of library on public.profiles for each row execute function public.require_vault_factor();
create trigger require_factor before insert on public.document_versions for each row execute function public.require_vault_factor();
