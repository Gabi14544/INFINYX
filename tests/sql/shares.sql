begin;
do $$
declare
 u uuid:=gen_random_uuid(); other_user uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); d uuid:=gen_random_uuid();
 item uuid:=gen_random_uuid(); version uuid; path text:=u||'/'||d||'/'||gen_random_uuid()||'.enc';
 secret text:=repeat('a',64); token text:=repeat('b',64); p jsonb; guest jsonb; r jsonb;
begin
 assert not has_schema_privilege('authenticated','infinyx','usage');
 assert not has_function_privilege('anon','public.share_guest(text,jsonb,text)','execute');
 assert not has_function_privilege('authenticated','public.share_owner(uuid,text,jsonb)','execute');
 assert not has_function_privilege('authenticated','public.share_cleanup()','execute');
 assert not exists(select 1 from storage.buckets where id in ('vault_inbox','vault_shares') and public);
 insert into auth.users values(u,'owner@example.invalid'),(other_user,'other@example.invalid');
 perform set_config('request.jwt.claim.sub',u::text,true);
 p:=jsonb_build_object('link',l,'revision',0,'title',repeat('a',50),'verifier',secret,'minutes',10,
   'files',1,'bytes',20,'items','[]'::jsonb,'recipient',repeat('a',200),'sealed',repeat('z',200));
 guest:=jsonb_build_object('link',l,'network','one','site','two','verifier',secret,'item',item,
   'bytes',4,'meta',repeat('a',30),'wrapped',repeat('k',512));
 perform public.share_owner(u,'create',p);
 assert (public.share_guest('enter',guest,token)->>'error')='denied';
 perform public.share_owner(u,'activate',p);
 assert (public.share_owner(other_user,'list','{}')->'links')='[]'::jsonb;
 begin
  perform public.share_owner(other_user,'revoke',p);
  raise exception 'cross-owner revocation';
 exception when raise_exception then if sqlerrm<>'denied' then raise; end if; end;
 for i in 1..5 loop
  assert (public.share_guest('enter',guest||'{"verifier":"wrong"}',token)->>'error')='denied';
 end loop;
 assert (public.share_guest('enter',guest,token)->>'error')='limited';
 delete from infinyx.share_attempts;
 r:=public.share_guest('enter',guest,token);
 assert r->'items'='[]'::jsonb and r->>'files'='1' and not (r ? 'sealed');
 assert (public.share_guest('status',guest,'wrong')->>'error')='closed';
 assert (public.share_guest('get',guest,token)->>'error')='denied';
 assert (public.share_guest('reserve',guest||'{"bytes":21}',token)->>'error')='limit';
 update public.profiles set quota_bytes=19 where id=u;
 begin
  perform public.share_guest('reserve',guest,token);
  raise exception 'quota bypass';
 exception when raise_exception then if sqlerrm<>'share_quota' then raise; end if; end;
 update public.profiles set quota_bytes=524288000 where id=u;
 assert public.share_guest('reserve',guest,token)->>'ok'='true';
 assert public.vault_usage()=20;
 assert public.share_guest('reserve',guest,token)->>'error'='limit';
 assert public.share_guest('send',guest,token)->>'bytes'='4';
 assert public.share_guest('send',guest,token)->>'error'='denied';
 assert public.share_guest('delivered',guest,token)->>'error'='denied';
 insert into storage.objects(bucket_id,name,metadata) values('vault_inbox',l||'/'||item,'{"size":20}');
 assert public.share_guest('delivered',guest,token)->>'ok'='true';
 update infinyx.share_links set expires=now() where id=l;
 assert public.share_guest('status',guest,token)->>'error'='closed';
 assert public.share_guest('send',guest,token)->>'error'='closed';
 assert public.share_cleanup()='[]'::jsonb;
 assert (select state='expired' from infinyx.share_links where id=l);
 assert public.share_owner(u,'receive',guest)->>'bytes'='4';
 update infinyx.share_uploads set expires=now() where id=item;
 assert public.share_cleanup()->0->>'bucket_id'='vault_inbox';
 assert not exists(select 1 from infinyx.share_keys);
 assert public.share_owner(u,'list','{}')->'inbox'='[]'::jsonb;

 insert into storage.objects(bucket_id,name,owner_id,metadata) values('vault_files',path,u::text,'{"size":20}');
 perform public.commit_vault_version(d,1,path,repeat('ab',12),'v2:'||repeat('ab',12)||':YWJj');
 select id into version from public.document_versions where document_id=d;
 l:=gen_random_uuid();
 p:=p||jsonb_build_object('link',l,'files',0,'bytes',0,'items',jsonb_build_array(
   jsonb_build_object('id',version,'bytes',4,'meta',repeat('m',40))));
 guest:=guest||jsonb_build_object('link',l,'item',version);
 begin
  perform public.share_owner(other_user,'create',p);
  raise exception 'foreign version shared';
 exception when raise_exception then if sqlerrm<>'share_stale' then raise; end if; end;
 perform public.share_owner(u,'create',p);
 begin
  perform public.share_owner(u,'activate',p);
  raise exception 'partial published';
 exception when raise_exception then if sqlerrm<>'share_stale' then raise; end if; end;
 insert into storage.objects(bucket_id,name,metadata) values('vault_shares',l||'/'||version,'{"size":20}');
 perform public.share_owner(u,'stored',guest);
 perform public.share_owner(u,'activate',p);
 assert public.share_guest('enter',guest,token)->'items'->0->>'id'=version::text;
 assert public.share_guest('reserve',guest,token)->>'error'='denied';
 assert public.share_guest('get',guest,token)->>'bytes'='4';
 assert public.share_guest('exit',guest,token)->>'ok'='true';
 assert public.share_guest('get',guest,token)->>'error'='closed';
 perform public.share_guest('enter',guest,token);
 perform public.save_library_with_trash(0,repeat('ab',12)||':YWJj',array[d]);
 assert public.share_guest('get',guest,token)->>'error'='closed';
 assert (select state='revoked' from infinyx.share_links where id=l);
 assert jsonb_array_length(public.share_cleanup())=2;
 assert exists(select from public.audit_logs where action='SHARE_RESOURCE_REMOVED');
end $$;
set local role authenticated;
do $$ begin
 assert not exists(select from storage.objects where bucket_id in ('vault_inbox','vault_shares'));
end $$;
rollback;
