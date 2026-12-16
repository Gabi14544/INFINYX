-- Consulta de solo lectura. Ejecutar en la base de ensayo a la que apunta la app.
-- Muestra disponibilidad de la biblioteca sin consultar perfiles ni secretos.
with schema_check as (
  select
    count(*) filter (where column_name = 'library' and data_type = 'text') = 1 as library,
    count(*) filter (where column_name = 'library_revision' and data_type = 'integer') = 1 as revision,
    count(*) filter (where column_name = 'quota_bytes') = 1 as quota
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
)
select
  library and revision as columnas_biblioteca,
  to_regprocedure('public.save_library(integer,text)') is not null as guardar_biblioteca,
  coalesce(has_function_privilege('authenticated', to_regprocedure('public.save_library(integer,text)'), 'EXECUTE'), false)
    as permiso_guardar,
  to_regprocedure('public.vault_factor_ok()') is not null as comprobacion_factor,
  quota and to_regprocedure('public.vault_usage()') is not null as medicion_uso
from schema_check;
