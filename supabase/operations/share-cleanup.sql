-- Solo ensayo alojado. Crear previamente los dos valores desde Vault.
-- Requiere pg_cron, pg_net y Supabase Vault. Nunca pegar el secreto en este archivo.
begin;
do $$
declare base text; token text;
begin
 select decrypted_secret into base from vault.decrypted_secrets where name='infinyx_project_url';
 select decrypted_secret into token from vault.decrypted_secrets where name='infinyx_cleanup_key';
 if base is null or base !~ '^https://[a-z0-9]+\.supabase\.co$' or token is null or length(token)<32 then
  raise exception 'Revisá el origen del proyecto y la clave de limpieza en Vault';
 end if;
end $$;

select cron.schedule(
 'infinyx-share-cleanup',
 '*/15 * * * *',
 $job$
 select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='infinyx_project_url')
          || '/functions/v1/share-cleanup',
   headers := jsonb_build_object(
     'Content-Type','application/json',
     'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='infinyx_cleanup_key')
   ),
   body := '{}'::jsonb,
   timeout_milliseconds := 60000
 );
 $job$
);
commit;
