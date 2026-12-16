create function infinyx.prepare(u uuid, l uuid, p jsonb) returns void language plpgsql set search_path='' as $$
declare n int:=jsonb_array_length(p->'items'); files int:=(p->>'files')::int; rev int; total bigint;
begin
 select library_revision into rev from public.profiles where id=u for update;
 if rev is null or rev is distinct from (p->>'revision')::int then raise exception 'share_stale'; end if;
 select coalesce(sum((e->>'bytes')::bigint+16),0) into total from jsonb_array_elements(p->'items') e;
 perform infinyx.check_space(u,total);
 insert into infinyx.share_links(id,owner,title,verifier,minutes,revision,expected,max_files,max_bytes)
 values(l,u,p->>'title',p->>'verifier',(p->>'minutes')::int,rev,n,files,(p->>'bytes')::bigint);
 if files>0 then
  insert into infinyx.share_keys values(l,p->>'recipient',p->>'sealed');
 end if;
 insert into infinyx.share_resources(link,id,document,bytes,meta)
 select l,v.id,d.id,(e->>'bytes')::bigint,e->>'meta' from jsonb_array_elements(p->'items') e
 join public.document_versions v on v.id=(e->>'id')::uuid
 join public.documents d on d.id=v.document_id and d.user_id=u and not d.deleting
 join storage.objects o on o.bucket_id='vault_files' and o.name=v.storage_path and o.owner_id=u::text
 where e->>'meta' is not null and (o.metadata->>'size')::bigint=(e->>'bytes')::bigint+16;
 if (select count(*) from infinyx.share_resources where link=l)<>n then raise exception 'share_stale'; end if;
end $$;

create function public.share_owner(actor uuid,op text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l uuid:=(p->>'link')::uuid; item uuid:=(p->>'item')::uuid;
 s infinyx.share_links; n bigint; result jsonb;
begin
 if actor is null then raise exception 'denied'; end if;
 if op='list' then
  select jsonb_build_object('now',now(),'links',coalesce(jsonb_agg(jsonb_build_object(
   'id',a.id,'title',a.title,'created',a.created,'issued',a.issued,'expires',a.expires,
   'state',case when a.state='active' and a.expires<=now() then 'expired' else a.state end,
   'visits',a.visits,'downloads',a.downloads,'files',a.max_files,'bytes',a.max_bytes,
   'versions',array(select r.id from infinyx.share_resources r where r.link=a.id and not r.removed),
   'received',(select count(*) from infinyx.share_uploads i where i.link=a.id and i.delivered is not null),
   'used',(select coalesce(sum(bytes),0) from infinyx.share_uploads where link=a.id and delivered is not null),
   'size',(select coalesce(sum(bytes),0) from infinyx.share_resources where link=a.id and not cleaned)
   ) order by a.created desc),'[]')) into result from infinyx.share_links a where a.owner=actor;
  return result || jsonb_build_object('inbox',coalesce((select jsonb_agg(jsonb_build_object(
   'id',i.id,'link',i.link,'expires',i.expires,'delivered',i.delivered,'meta',i.meta,
   'wrapped',i.wrapped,'sealed',k.sealed,'size',i.bytes) order by i.delivered desc)
   from infinyx.share_uploads i join infinyx.share_links a on a.id=i.link join infinyx.share_keys k on k.link=i.link
   where a.owner=actor and i.state='pending' and i.expires>now()),'[]'));
 end if;
 if op='create' then
  perform infinyx.prepare(actor,l,p);
  return '{"ok":true}';
 end if;
 select * into s from infinyx.share_links where id=l and owner=actor for update;
 if not found then raise exception 'denied'; end if;
 if op='revoke' or op='fail' then
  if op='fail' and s.state<>'preparing' then raise exception 'denied'; end if;
  perform infinyx.close_link(l,case when op='fail' then 'error' else 'revoked' end);
 elsif op='receive' or op='reject' then
  select bytes into n from infinyx.share_uploads where id=item and link=l and state='pending' and expires>now() for update;
  if not found then raise exception 'denied'; end if;
  if op='receive' then return jsonb_build_object('bytes',n); end if;
  update infinyx.share_uploads set state='rejected' where id=item;
  perform infinyx.log(l,'INBOX_REJECTED',item);
 elsif s.state<>'preparing' or s.created<now()-interval '24 hours' then raise exception 'denied';
 elsif op='activate' then
  if not exists(select 1 from public.profiles where id=actor and library_revision=s.revision)
    or (select count(*) from infinyx.share_resources where link=l and ready and not removed)<>s.expected
  then raise exception 'share_stale'; end if;
  update infinyx.share_links set state='active',issued=now(),expires=now()+make_interval(mins=>minutes)
   where id=l returning expires into s.expires;
  perform infinyx.log(l,'SHARE_CREATED');
  return jsonb_build_object('expires',s.expires);
 elsif op='put' then
  select bytes into n from infinyx.share_resources where link=l and id=item and not ready and not removed;
  if not found then raise exception 'denied'; end if;
  return jsonb_build_object('bytes',n);
 elsif op='stored' then
  update infinyx.share_resources set ready=true where link=l and id=item and meta is not null and not removed and
    exists(select 1 from storage.objects where name=l::text||'/'||item::text and bucket_id='vault_shares'
     and (metadata->>'size')::bigint=bytes+16);
  if not found then raise exception 'denied'; end if;
 else raise exception 'denied'; end if;
 return '{"ok":true}';
end $$;
revoke all on function public.share_owner(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.share_owner(uuid,text,jsonb) to service_role;

-- Incorporación idempotente: recibir la entrega y confirmar la versión comparten una transacción.
create function public.accept_delivery(delivery uuid,p_document_id uuid,p_version_number int,p_storage_path text,p_iv text,p_metadata text)
returns uuid language plpgsql security definer set search_path='' as $$
declare l uuid; v uuid;
begin
 select i.link into l from infinyx.share_uploads i join infinyx.share_links a on a.id=i.link
 where i.id=delivery and a.owner=auth.uid() and i.state='pending' and i.expires>now() for update of i;
 if not found or not public.vault_factor_ok() then raise exception 'denied'; end if;
 v:=public.commit_vault_version(p_document_id,p_version_number,p_storage_path,p_iv,p_metadata);
 update infinyx.share_uploads set state='accepted' where id=delivery;
 perform infinyx.log(l,'INBOX_ACCEPTED',delivery);
 return v;
end $$;
revoke all on function public.accept_delivery(uuid,uuid,int,text,text,text) from public,anon;
grant execute on function public.accept_delivery(uuid,uuid,int,text,text,text) to authenticated;
