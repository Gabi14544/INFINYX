begin;
insert into auth.users values('11111111-1111-4111-8111-111111111111','a@example.invalid');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$ begin
 if public.save_library(0,repeat('ab',12)||':YWJj')<>1 then raise exception 'revision';end if;
 begin
  perform public.save_library(0,repeat('ab',12)||':YWJj');
  raise exception 'stale update accepted';
 exception when raise_exception then if sqlerrm<>'Revision conflict' then raise; end if; end;
end $$;
reset role;
insert into auth.mfa_factors values('11111111-1111-4111-8111-111111111111','verified');
set local role authenticated;
do $$ begin
 if exists(select from public.profiles) then raise exception 'missing MFA guard'; end if;
 begin
  perform public.save_library(1,repeat('ab',12)||':YWJj');
  raise exception 'missing MFA write guard';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin
 if not exists(select from public.profiles where library_revision=1) then raise exception 'MFA blocked'; end if;
end $$;
reset role;
update public.profiles set quota_bytes=100;
insert into auth.sessions values('11111111-1111-4111-8111-111111111111',now(),null);
set local role authenticated;
do $$ begin
 if public.quota_allows(101) or not public.quota_allows(100) then raise exception 'quota'; end if;
 if (select count(*) from public.vault_sessions())<>1 then raise exception 'session'; end if;
 if has_function_privilege('authenticated','public.unlinked_vault_objects()','execute') then raise exception 'exposed maintenance'; end if;
end $$;
rollback;
