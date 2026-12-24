# INFINYX 3.1 · Prueba aislada

Esta rama requiere un entorno propio para la beta. La demostración en `/demo` utiliza
datos ficticios. Los enlaces que genera la demostración carecen de validez externa.

## 1. Arranque local

Con Docker activo, Node 24 y pnpm 11.25.0, desde una carpeta de prueba limpia, ejecutá

```bash
git clone --branch Infinyx_prueba --single-branch https://github.com/Gabi14544/INFINYX.git
cd INFINYX
pnpm install --frozen-lockfile
pnpm exec supabase start -x realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
pnpm exec supabase migration up --local
pnpm dev:local
```

En una instancia local anterior, respaldá la base y los objetos antes de migrar.
Evitá usar dos copias del repositorio a la vez con el mismo proyecto local.
Abrí http://127.0.0.1:5182/acceso?registro y creá una cuenta ficticia. Definí
la contraseña adicional desde Documentos. Usá una ventana privada del mismo equipo
para el invitado. La dirección 127.0.0.1 apunta a la máquina de quien abre el enlace.

El servidor local activa las herramientas, usa los manejadores de las funciones
con Node y consulta Supabase local en 54321. Ejecuta la limpieza cada 15 minutos
mientras está encendido. Para las pruebas automáticas cerrá primero Vite con Ctrl+C.

```bash
pnpm test:sql
pnpm test:coverage
pnpm exec playwright install chromium
pnpm test:local
pnpm test:ui-coverage
pnpm exec supabase stop
```

`test:local` incluye `test:sharing`. Este último se puede ejecutar solo con
el puerto 5182 libre y Supabase local iniciado. Crea y elimina una cuenta de prueba.
En el [README](../README.md) figuran los demás controles del proyecto.

## 2. Recorrido de aceptación

1. Subí tres veces un TXT con el mismo nombre. Usá los mismos bytes en v1 y v3
   y una palabra distinta en v2. Compará las versiones y otro documento.
   Las dos huellas son las registradas antes de cifrar. El ZIP representa una carpeta
   completa y puede cambiar por sus metadatos internos. El resultado indica igualdad
   exacta, sin porcentajes ni indicación del párrafo modificado.
2. En **Acceso temporal** elegí un nombre, los permisos y las versiones. Toda la
   bóveda actual incluye todas las versiones disponibles fuera de la papelera.
   Las versiones futuras quedan fuera. Revisá los nombres de descarga y el
   espacio temporal del resumen. Confirmá con tu contraseña adicional.
3. La vigencia comienza al completar la preparación. Permití entre 1 y 1440 minutos.
   El enlace puede utilizarse varias veces. Guardalo al crearlo y enviá el código
   de ocho cifras por otro canal. Si lo perdés, revocá y generá otro.
4. Abrí el enlace en una sesión privada y comprobá que solo aparezca lo autorizado.
   Probá un código equivocado y luego el correcto. Tras cinco fallos del enlace queda
   bloqueado 15 minutos. Hay límites adicionales por red y origen.
5. Revocá con la sesión abierta. La siguiente solicitud se rechaza. Repetí con
   un enlace de un minuto y esperá a que venza. La página consulta cambios cada
   15 segundos mientras está libre. La decisión de acceso se toma en el servidor.
6. Creá un permiso exclusivo para subir. Comprobá que el invitado no vea el catálogo.
   Se pueden entregar de 1 a 20 archivos, hasta 50 MiB cada uno y un total configurable
   de 1 a 500 MiB por enlace, sujeto al espacio disponible y al proveedor.
7. En **Bandeja de entrada**, rechazá una entrega y aceptá otra. Elegí nombre y carpeta.
   Si coincide el nombre original de un documento, confirmá la nueva versión o
   renombrá la entrega. Un documento en la papelera o con tres versiones requiere
   otro nombre. Descargá la copia incorporada y compará los bytes.
8. Revisá **Actividad**. Comprobá la retirada al enviar el documento a la papelera
   desde esta versión. Restaurarlo no vuelve a agregarlo al enlace.

## 3. Ensayo remoto entre dos dispositivos

Usá un proyecto nuevo de Supabase y un origen HTTPS de ensayo en Pages.
Verificá el identificador de destino antes de aplicar cambios. Mantené separados
los datos, usuarios, claves y dominios de producción. No mezcles clientes anteriores
con este backend. La papelera se cifra y solo el cliente actualizado comunica la retirada.

- En un proyecto nuevo aplicá todas las migraciones en orden mediante la CLI.
  En un entorno 3.0 ya actualizado revisá que solo estén pendientes las seis
  `20261216*.sql` y `20261221*.sql`. Ante diferencias de historial, detené la
  actualización y revisá el esquema.
- Configurá Auth, correo, TOTP y las redirecciones según el README.
- En Edge Functions configurá `VAULT_ALLOWED_ORIGINS` con el origen exacto de ensayo
  sin barra final. Generá `SHARE_PEPPER`, `SHARE_CLEANUP_KEY` y `VAULT_CLEANUP_SECRET`
  con tres ejecuciones independientes de `openssl rand -hex 32`. Guardá cada valor como
  secreto de servidor. Las funciones usan las variables internas SUPABASE_URL,
  SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY. Confirmá que estén disponibles en el
  entorno. El cliente admite la clave pública sb_publishable_… en VITE_SUPABASE_ANON_KEY.

```bash
pnpm exec supabase link --project-ref "$REF_ENSAYO"
pnpm exec supabase db push --linked --dry-run
# Revisar la lista antes de aplicar.
pnpm exec supabase db push --linked
for funcion in vault-access vault-cleanup share-management share-access share-cleanup
do
  pnpm exec supabase functions deploy "$funcion" --project-ref "$REF_ENSAYO"
done
```

- Habilitá pg_cron, pg_net y Vault en el proyecto de ensayo. En Vault creá
  `infinyx_project_url` con https://REF.supabase.co usando la referencia real de
  ensayo sin barra final, `infinyx_cleanup_key` con el mismo valor de SHARE_CLEANUP_KEY
  e `infinyx_vault_cleanup_secret` con el mismo valor de VAULT_CLEANUP_SECRET.
  Ejecutá [la programación de accesos](../supabase/operations/share-cleanup.sql) y
  [la limpieza de bóveda](../supabase/operations/vault-cleanup.sql) en el editor SQL.
  Verificá los trabajos `infinyx-share-cleanup` e `infinyx-vault-cleanup` en Cron y la
  respuesta HTTP 200 de ambas funciones en sus registros. Un trabajo SQL que se encola
  con éxito puede fallar en HTTP.
- Configurá el proyecto independiente de Pages con la rama Infinyx_prueba,
  raíz del repositorio, `pnpm build` y `dist`. Usá NODE_VERSION=24.22.1,
  PNPM_VERSION=11.25.0, SITE_URL igual al origen real del ensayo,
  VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY de ensayo,
  VITE_ENABLE_KEY_ROTATION=0 y VITE_ENABLE_SHARING=1. Recompilá tras cambiar variables.
- Repetí el recorrido con dos dispositivos. Verificá HTTPS, límites de tamaño de
  Storage y del gateway, memoria y tiempos de Edge Functions con archivos grandes.

## 4. Operación y retiro

Las copias ocupan espacio hasta su limpieza física. Para aceptar una entrega
se necesita espacio adicional para la versión definitiva. Las entregas ya recibidas
siguen disponibles siete días desde su recepción aunque expire o se revoque el enlace.
Los envíos interrumpidos se limpian tras 15 minutos y las preparaciones abandonadas
tras 24 horas. La tarea también elimina objetos temporales huérfanos. Los eventos
y el historial de enlaces tienen retención independiente.

Al retirar el ensayo, revocá los enlaces, resolvé la bandeja, verificá la limpieza
y recién entonces desactivá las funciones y el trabajo programado. Quitar el indicador
de la interfaz por sí solo no revoca accesos. Rotar SHARE_PEPPER invalida códigos y
sesiones vigentes. Conservá los respaldos y evitá revertir tablas con datos.
