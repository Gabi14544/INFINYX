-- Storage elimina físicamente mediante su API. Los reintentos no borran objetos activos.
create function public.share_cleanup() returns jsonb language plpgsql security definer set search_path='' as $$
declare row record;
begin
 for row in select * from infinyx.share_links where (state='active' and expires<=now())
  or (state='preparing' and created<=now()-interval '24 hours') for update skip locked loop
   perform infinyx.close_link(row.id,case when row.state='active' then 'expired' else 'error' end);
 end loop;
 update infinyx.share_uploads set state='failed'
   where state in ('reserved','sending') and created<now()-interval '15 minutes';
 for row in update infinyx.share_uploads set state='expired' where state='pending' and expires<=now() returning link,id loop
   perform infinyx.log(row.link,'INBOX_EXPIRED',row.id);
 end loop;
 delete from infinyx.share_sessions where expires<=now();
 delete from infinyx.share_attempts where started<now()-interval '30 minutes' and coalesce(blocked,now())<=now();
 delete from infinyx.share_keys k where not exists(select 1 from infinyx.share_links
   where id=k.link and state in ('active','preparing'))
 and not exists(select 1 from infinyx.share_uploads where link=k.link and state='pending');

 update infinyx.share_resources r set cleaned=true,meta=null where removed and not cleaned and not exists(
  select 1 from storage.objects where bucket_id='vault_shares' and name=r.link::text||'/'||r.id::text);
 update infinyx.share_uploads u set cleaned=true,meta=repeat('-',30),wrapped=repeat('-',512)
 where state in ('failed','accepted','rejected','expired') and not cleaned and not exists(
  select 1 from storage.objects where bucket_id='vault_inbox' and name=u.link::text||'/'||u.id::text);

 return (select coalesce(jsonb_agg(candidate),'[]') from (
  select o.bucket_id,o.name from storage.objects o
  where (o.bucket_id='vault_shares' and not exists(
    select 1 from infinyx.share_resources r where not r.removed and o.name=r.link::text||'/'||r.id::text))
  or (o.bucket_id='vault_inbox' and not exists(
    select 1 from infinyx.share_uploads i where i.state in ('reserved','sending','pending') and o.name=i.link::text||'/'||i.id::text))
  order by o.created_at limit 500
 ) candidate);
end $$;
revoke all on function public.share_cleanup() from public,anon,authenticated;
grant execute on function public.share_cleanup() to service_role;
revoke all on all functions in schema infinyx from public,anon,authenticated;
