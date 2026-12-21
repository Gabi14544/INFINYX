-- Solo entorno alojado. Crear previamente los dos valores desde Vault.
-- Requiere pg_cron, pg_net y Supabase Vault. Nunca pegar el secreto en este archivo.
begin;
do $$
declare base text; token text;
begin
 select decrypted_secret into base from vault.decrypted_secrets where name='infinyx_project_url';
 select decrypted_secret into token from vault.decrypted_secrets where name='infinyx_vault_cleanup_secret';
 if base is null or base !~ '^https://[a-z0-9]+\.supabase\.co$' or token is null or length(token)<32 then
  raise exception 'Revisá el origen del proyecto y el secreto de limpieza de bóveda en Vault';
 end if;
end $$;

select cron.schedule(
 'infinyx-vault-cleanup',
 '0 */6 * * *',
 $job$
 select net.http_post(
   url := (select decrypted_secret from vault.decrypted_secrets where name='infinyx_project_url')
          || '/functions/v1/vault-cleanup',
   headers := jsonb_build_object(
     'Content-Type','application/json',
     'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='infinyx_vault_cleanup_secret')
   ),
   body := '{}'::jsonb,
   timeout_milliseconds := 60000
 );
 $job$
);
commit;
