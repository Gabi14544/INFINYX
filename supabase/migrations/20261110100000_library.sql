alter table public.profiles add column library text,add column library_revision integer not null default 0;
create function public.save_library(expected integer,payload text)
returns integer language plpgsql security definer set search_path='' as $$
declare revision integer;
begin
 if payload is null or octet_length(payload)>1048576 or payload !~ '^[0-9a-f]{24}:[A-Za-z0-9+/]+=*$'
 then raise exception 'Invalid library'; end if;
 update public.profiles set library=payload,library_revision=library_revision+1
 where id=auth.uid() and library_revision=expected returning library_revision into revision;
 if not found then raise exception 'Revision conflict'; end if;
 return revision;
end $$;
revoke all on function public.save_library(integer,text) from public,anon;
grant execute on function public.save_library(integer,text) to authenticated;
