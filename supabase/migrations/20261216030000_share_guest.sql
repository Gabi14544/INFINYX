create function infinyx.blocked(k text) returns boolean language sql set search_path='' as $$
 select exists(select 1 from infinyx.share_attempts where scope=k and blocked>now())
$$;
create function infinyx.miss(k text, ceiling int) returns void language plpgsql set search_path='' as $$
begin
 insert into infinyx.share_attempts as a(scope) values(k) on conflict(scope) do update set
 count=case when a.started<now()-interval '15 minutes' then 1 else a.count+1 end,
 started=case when a.started<now()-interval '15 minutes' then now() else a.started end;
 update infinyx.share_attempts set blocked=now()+interval '15 minutes' where scope=k and count>=ceiling;
end $$;

create function public.share_guest(op text,p jsonb,token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l uuid:=(p->>'link')::uuid; item uuid:=(p->>'item')::uuid; s infinyx.share_links;
 n bigint; used bigint; files int; key text:='link:'||l; host text:='ip:'||(p->>'network');
 site text:='origin:'||(p->>'site'); result jsonb;
begin
 if op='enter' and (infinyx.blocked(key) or infinyx.blocked(host) or infinyx.blocked(site)) then
   return '{"error":"limited"}';
 end if;
 select * into s from infinyx.share_links where id=l for update;
 if op='enter' then
  if infinyx.blocked(key) then return '{"error":"limited"}'; end if;
  if s.state is distinct from 'active' or s.expires<=now() or s.verifier is distinct from p->>'verifier' then
   perform infinyx.miss(host,40);
   perform infinyx.miss(site,500);
   if s.state='active' and s.expires>now() then
     perform infinyx.miss(key,5);
     perform infinyx.log(l,'SHARE_FAILED');
   end if;
   return '{"error":"denied"}';
  end if;
  delete from infinyx.share_attempts where scope=key;
  insert into infinyx.share_sessions values(token_hash,l,s.expires);
  update infinyx.share_links set visits=visits+1 where id=l;
  perform infinyx.log(l,'SHARE_ACCESSED');
 elsif s.state is distinct from 'active' or s.expires<=now() or not exists(
  select 1 from infinyx.share_sessions where link=l and token=token_hash and expires>now()
 ) then return '{"error":"closed"}';
 end if;
 if op='exit' then
  delete from infinyx.share_sessions where token=token_hash;
  return '{"ok":true}';
 end if;
 if op in ('enter','status') then
  select count(*),coalesce(sum(bytes),0) into files,used from infinyx.share_uploads where link=l and state<>'failed';
  select jsonb_build_object('now',now(),'expires',s.expires,'files',s.max_files-files,'bytes',s.max_bytes-used,
    'recipient',(select recipient from infinyx.share_keys where link=l),
    'items',coalesce(jsonb_agg(jsonb_build_object('id',r.id,'meta',r.meta,'size',r.bytes)),'[]'))
    into result from infinyx.share_resources r join public.documents d on r.document=d.id
    where r.link=l and r.ready and not r.removed and not d.deleting;
  return result;
 elsif op='get' then
  select r.bytes into n from infinyx.share_resources r join public.documents d on d.id=r.document
    where r.link=l and r.id=item and r.ready and not r.removed and not d.deleting;
  if not found then return '{"error":"denied"}'; end if;
  update infinyx.share_links set downloads=downloads+1 where id=l;
  perform infinyx.log(l,'SHARE_DOWNLOAD_AUTHORIZED',item);
  return jsonb_build_object('bytes',n);
 elsif s.max_files=0 then return '{"error":"denied"}';
 elsif op='reserve' then
  n:=(p->>'bytes')::bigint;
  select count(*),coalesce(sum(bytes),0) into files,used from infinyx.share_uploads where link=l and state<>'failed';
  if files>=s.max_files or used+n>s.max_bytes then return '{"error":"limit"}'; end if;
  perform infinyx.check_space(s.owner,n+16);
  insert into infinyx.share_uploads(id,link,token,bytes,meta,wrapped)
   values(item,l,token_hash,n,p->>'meta',p->>'wrapped');
 elsif op='send' then
  update infinyx.share_uploads set state='sending' where id=item and link=l and token=token_hash and state='reserved'
    and created>now()-interval '15 minutes' returning bytes into n;
  if not found then return '{"error":"denied"}'; end if;
  return jsonb_build_object('bytes',n);
 elsif op='delivered' then
  update infinyx.share_uploads set state='pending',delivered=now(),expires=now()+interval '7 days'
   where id=item and link=l and token=token_hash and state='sending'
    and exists(select 1 from storage.objects where name=l::text||'/'||item::text and bucket_id='vault_inbox'
    and (metadata->>'size')::bigint=bytes+16);
  if not found then return '{"error":"denied"}'; end if;
  perform infinyx.log(l,'SHARE_UPLOAD',item);
 elsif op='abort' then
  update infinyx.share_uploads set state='failed' where id=item and link=l and token=token_hash and state in ('reserved','sending');
 else return '{"error":"denied"}'; end if;
 return '{"ok":true}';
end $$;
revoke all on function public.share_guest(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.share_guest(text,jsonb,text) to service_role;
