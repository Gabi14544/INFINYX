-- Compartición independiente de las tablas y objetos definitivos.
create schema if not exists infinyx;
revoke all on schema infinyx from public,anon,authenticated;
create table infinyx.share_links(
 id uuid primary key,
 owner uuid not null references auth.users on delete cascade,
 title text not null check(length(title) between 30 and 1200),
 verifier text not null check(length(verifier)=64),
 state text not null default 'preparing' check(state in ('preparing','active','expired','revoked','error')),
 created timestamptz not null default now(), issued timestamptz, expires timestamptz,
 minutes int not null check(minutes between 1 and 1440),
 revision int not null,
 expected int not null check(expected>=0),
 max_files int not null check(max_files between 0 and 20),
 max_bytes bigint not null check(max_bytes between 0 and 524288000),
 visits int not null default 0, downloads int not null default 0,
 check(expected>0 or max_files>0),
 check((max_files=0)=(max_bytes=0))
);
create index share_owner on infinyx.share_links(owner,created desc);
create table infinyx.share_resources(
 link uuid references infinyx.share_links on delete cascade,
 id uuid not null, -- identificador de la versión
 document uuid not null,
 bytes bigint not null check(bytes between 1 and 52428800),
 meta text check(length(meta) between 30 and 32768), ready boolean not null default false,
 removed boolean not null default false, cleaned boolean not null default false,
 primary key(link,id)
);
create index share_document on infinyx.share_resources(document) where not removed;
create table infinyx.share_keys(
 link uuid primary key references infinyx.share_links on delete cascade,
 recipient text not null check(length(recipient) between 100 and 3000),
 sealed text not null check(length(sealed) between 100 and 6000)
);
create table infinyx.share_sessions(
 token text primary key check(length(token)=64),
 link uuid not null references infinyx.share_links on delete cascade, expires timestamptz not null
);
create index share_sessions_link on infinyx.share_sessions(link);
create table infinyx.share_attempts(
 scope text primary key, started timestamptz not null default now(),
 count int not null default 1, blocked timestamptz
);
create table infinyx.share_uploads(
 id uuid primary key, link uuid not null references infinyx.share_links on delete cascade,
 token text not null, bytes bigint not null check(bytes between 1 and 52428800),
 meta text not null check(length(meta) between 30 and 32768),
 wrapped text not null check(length(wrapped)=512),
 state text not null default 'reserved' check(state in ('reserved','sending','pending','accepted','rejected','expired','failed')),
 created timestamptz not null default now(), delivered timestamptz, expires timestamptz,
 cleaned boolean not null default false
);
create index share_uploads_link on infinyx.share_uploads(link);
do $$ declare t text; begin
 foreach t in array array['share_links','share_resources','share_keys','share_sessions','share_attempts','share_uploads'] loop
   execute format('alter table infinyx.%I enable row level security',t);
   execute format('revoke all on infinyx.%I from public,anon,authenticated',t);
 end loop;
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
select b,b,false,52428816,array['application/octet-stream'] from unnest(array['vault_shares','vault_inbox']) b;
create policy private_share_objects on storage.objects as restrictive for all to authenticated,anon
 using(bucket_id not in ('vault_shares','vault_inbox')) with check(bucket_id not in ('vault_shares','vault_inbox'));

create function infinyx.log(l uuid, event text, item uuid default null) returns void
language sql set search_path='' as $$
 insert into public.audit_logs(user_id,action,details)
 select owner,event,jsonb_strip_nulls(jsonb_build_object('link',l,'item',item)) from infinyx.share_links where id=l
$$;

-- Las reservas cuentan hasta que se elimina el objeto físico. Nunca se duplica su tamaño.
create function infinyx.usage(u uuid) returns bigint language sql stable set search_path='' as $$
 select coalesce((select sum((metadata->>'size')::bigint) from storage.objects
   where bucket_id='vault_files' and owner_id=u::text),0)
 + coalesce((select sum(r.bytes+16) from infinyx.share_resources r join infinyx.share_links l on l.id=r.link
   where l.owner=u and not r.cleaned),0)
 + coalesce((select sum(i.bytes+16) from infinyx.share_uploads i join infinyx.share_links l on l.id=i.link
   where l.owner=u and not i.cleaned),0)
$$;
create or replace function public.vault_usage() returns bigint language sql stable security definer set search_path='' as $$
 select case when public.vault_factor_ok() then infinyx.usage(auth.uid()) else 0 end
$$;
create function infinyx.check_space(u uuid, needed bigint) returns void language plpgsql set search_path='' as $$
declare quota bigint;
begin
 select quota_bytes into quota from public.profiles where id=u for update;
 if not found or (quota is not null and infinyx.usage(u)+needed>quota) then raise exception 'share_quota'; end if;
end $$;

create function infinyx.close_link(l uuid, next_state text) returns void language plpgsql set search_path='' as $$
begin
 update infinyx.share_links set state=next_state,verifier=repeat('0',64) where id=l and state in ('preparing','active');
 if not found then return; end if;
 delete from infinyx.share_sessions where link=l;
 update infinyx.share_resources set removed=true where link=l;
 update infinyx.share_uploads set state='failed' where link=l and state in ('reserved','sending');
 perform infinyx.log(l,case next_state when 'expired' then 'SHARE_EXPIRED' when 'error' then 'SHARE_ERROR' else 'SHARE_REVOKED' end);
end $$;
create function infinyx.withdraw(u uuid,d uuid) returns void language plpgsql set search_path='' as $$
declare l infinyx.share_links;
begin
 for l in select * from infinyx.share_links where owner=u and state in ('preparing','active')
  and id in (select link from infinyx.share_resources where document=d and not removed) order by id for update loop
    update infinyx.share_resources set removed=true where link=l.id and document=d;
    perform infinyx.log(l.id,'SHARE_RESOURCE_REMOVED',d);
    if l.state='preparing' or (l.max_files=0 and not exists(select 1 from infinyx.share_resources where link=l.id and not removed))
    then perform infinyx.close_link(l.id,'revoked'); end if;
 end loop;
end $$;
create function infinyx.withdraw_deleted() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform infinyx.withdraw(old.user_id,old.id);
 return old;
end $$;
create trigger withdraw_deleted before delete on public.documents for each row execute function infinyx.withdraw_deleted();

-- El cliente que cifra la biblioteca comunica solo los identificadores retirados, en la misma transacción.
create function public.save_library_with_trash(expected int,payload text,removed uuid[]) returns int
language plpgsql security definer set search_path='' as $$
declare rev int; d uuid;
begin
 rev:=public.save_library(expected,payload);
 foreach d in array removed loop perform infinyx.withdraw(auth.uid(),d); end loop;
 return rev;
end $$;
revoke all on function public.save_library_with_trash(int,text,uuid[]) from public,anon;
grant execute on function public.save_library_with_trash(int,text,uuid[]) to authenticated;
