# INFINYX · 3.0.0-beta.1

INFINYX cifra documentos y carpetas en el navegador antes de subirlos. La bóveda
permite buscar archivos, organizarlos, consultar hasta tres versiones por documento
y comprobar la integridad de una descarga.

**Beta para evaluación con datos de prueba.** Conserva copias independientes y
comprueba que puedes restaurarlas. Consulta los [cambios](CHANGELOG.md) y la
[política de seguridad](SECURITY.md) antes de usarla.

## Cómo funciona

| Etapa | Responsabilidad |
| --- | --- |
| Acceso | Supabase Auth verifica la credencial derivada. El navegador abre la bóveda con la contraseña maestra. |
| Protección | Web Crypto cifra el contenido y los metadatos por separado. Las carpetas se empaquetan en ZIP antes de cifrarse. |
| Organización | PostgreSQL almacena la biblioteca cifrada y comprueba su revisión para evitar que una pestaña sobrescriba otra. |
| Descarga | La función `vault-access` valida la sesión, el segundo factor cuando corresponde y la contraseña adicional. El navegador descifra y verifica la huella. |
| Actividad | El servidor registra acciones como subidas y autorizaciones de descarga. |

El cliente utiliza React 19, TypeScript, Vite y Zustand. Supabase proporciona
Auth, PostgreSQL y Storage. Los informes sobre v2 en `docs/` describen versiones anteriores.

## Inicio rápido

Usa Node 24 según `.node-version`, pnpm 11.25.0 y, para integración, Docker sobre Linux.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Abre http://127.0.0.1:5173/ para ver la portada o [la demo](http://127.0.0.1:5173/demo) para trabajar con datos
ficticios en memoria. La demo se restablece al recargar. No requiere credenciales.
Para acceder a `/acceso` o `/acceso?registro`, configura un entorno conectado o usa Supabase local.

## Bóveda de pruebas con Supabase local

Con Docker iniciado, desde la raíz del proyecto, ejecuta estos comandos en un entorno
de desarrollo aislado. La primera descarga de imágenes puede tardar varios minutos.

```bash
pnpm exec supabase start -x realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
pnpm dev:local
```

Abre http://127.0.0.1:5182/acceso?registro y crea una cuenta de prueba. Usa una
frase de al menos 15 caracteres. Crea otra contraseña para descargar y eliminar.
Sube un TXT, vuelve a descargarlo y compara sus bytes. Prueba la organización,
las versiones y una copia desde Ajustes. La papelera se vacía manualmente.
La acción **Borrar todo** elimina también las versiones y los archivos de la papelera.

El script usa la API local en 54321 y el mismo manejador de autorización en Node.
Requiere puertos predeterminados y una base local con las siete migraciones.
Para una instancia local antigua, revisa las migraciones pendientes y aplica
`pnpm exec supabase migration up --local` tras guardar una copia.
La confirmación del alta depende de la configuración local de Auth.
La recuperación experimental se habilita en este modo. No uses credenciales reales.
Detén Vite con Ctrl+C y finaliza la pila local con `pnpm exec supabase stop`.

## Si faltan las carpetas o los favoritos

1. Comprueba a qué proyecto apunta el cliente. El puerto 5173 con un archivo
   .env.local puede usar otra base que el puerto 5182 de dev:local.
2. En el editor SQL de la instancia de ensayo, ejecuta la consulta de solo lectura
   de [diagnóstico](supabase/diagnostics/library.sql). Deberías ver cinco valores
   verdaderos. La consulta comprueba el esquema y permisos básicos.
3. Si faltan componentes, revisa el historial de migraciones con el administrador.
   En una base v2 las tres últimas son 20261110100000_library,
   20261111000000_second_factor y 20261112000000_operations. Haz una copia antes
   de aplicar, en orden, solo las pendientes. Evita reinicializar la base.
4. Pulsa **Sincronizar biblioteca**. Si hubo un conflicto, cierra primero el
   formulario y repite la edición sobre los datos sincronizados. Si todo el
   diagnóstico es correcto pero falla la lectura, comprueba la sesión y TOTP.
5. Crea una carpeta, marca un documento como favorito y vuelve a entrar.
   Las marcas se conservan en el perfil cifrado. En /demo se pierden al recargar.

Las tarjetas de Actividad cuentan los eventos cargados con los filtros actuales.
Una autorización indica que se permitió la descarga. El dispositivo puede interrumpir la transferencia después.

## Validación

```bash
pnpm check:size
pnpm lint
pnpm check:gateway
pnpm check:browser
pnpm build
pnpm test:coverage
pnpm test:sql
pnpm exec playwright install --with-deps chromium firefox webkit
pnpm test:ui-coverage
PW_ENGINE=firefox pnpm test:ui-coverage
PW_ENGINE=webkit pnpm test:ui-coverage
pnpm test:performance
pnpm audit
```

Para `test:sql` se usa un contenedor efímero de PostgreSQL 17 sin red.
`test:performance` necesita la compilación y Chrome o Chromium. Admite CHROME_PATH.
Los informes están en coverage/ y playwright-report/. Vitest limpia coverage/
al comenzar. Las mediciones de Vitest y del navegador tienen bases distintas.

Con Supabase local en marcha y el puerto 5182 libre, ejecuta `pnpm test:local`.
Crea cuentas temporales, prueba permisos, Auth, almacenamiento y Chromium y limpia
sus datos. No hace falta configurar una clave privilegiada en el frontend.
Los comandos test:live y test:live:browser son para integración remota explícita
con un proyecto de ensayo autorizado y separado. No los uses sobre producción.

### Accesibilidad de Seguridad en Firefox

Los tres motores comprueban las regiones, las etiquetas, los campos obligatorios,
el orden de tabulación y el diseño de ambos temas. Chromium y WebKit también
ejecutan axe sobre Seguridad. Firefox 159 se cierra durante ese análisis con
axe 4.14.1, incluso con pantalla virtual. Las demás vistas conservan sus
comprobaciones de axe en Firefox. Para reproducir el fallo al actualizar las
dependencias y comprobar si se puede reactivar esta auditoría, ejecuta

```bash
PW_ENGINE=firefox PW_FIREFOX_SECURITY_AXE=1 BROWSER_COVERAGE=1 pnpm exec playwright test security-audit
```

## Integración continua

El flujo [Checks](.github/workflows/checks.yml) se ejecuta en cada pull request
hacia `main` y en cada push a `main`. Una vez integrado, también admite ejecución
manual desde GitHub Actions. Usa datos ficticios y servicios locales.

- `validate` ejecuta los controles de tamaño, lint, tipos, compilación, cobertura,
  PostgreSQL y dependencias. Lighthouse exige una mediana mínima de 95 en cada
  categoría de la portada tras tres mediciones.
- `browser` ejecuta Playwright en Chromium, Firefox y WebKit. Los informes y la
  cobertura de cada motor se conservan como artefactos durante siete días.
- `integration` levanta Supabase local y comprueba Auth, Storage y PostgreSQL con
  el manejador de `vault-access` ejecutado en Node.
- `INFINYX-ready` exige el éxito de los tres grupos. Para impedir merges con
  fallos, selecciona este control como obligatorio en la protección de `main`.

Cloudflare Pages publica la rama de producción por separado. Revisa los controles
del pull request antes de integrar. El despliegue de Pages no aplica migraciones
ni actualiza las funciones de Supabase.

## Preparación de un entorno conectado

1. Antes de migrar una instancia existente revisa especialmente la transición
   histórica a v2, realiza una copia de datos y objetos y ensaya una restauración.
   Valida las migraciones aisladas antes de actualizar un servicio real.
2. Configura TOTP, correo transaccional y las plantillas de alta y acceso por correo
   para mostrar el código `{{ .Token }}`. Restringe las direcciones permitidas.
3. Publica vault-access después de migrar. Configura VAULT_ALLOWED_ORIGINS con
   orígenes exactos separados por comas. La función verifica la sesión en Auth y
   comprueba el segundo factor. Solo el servidor utiliza SUPABASE_SERVICE_ROLE_KEY.
4. Copia .env.example a .env.local para desarrollo conectado. Usa VITE_SUPABASE_URL
   y VITE_SUPABASE_ANON_KEY con la clave pública `sb_publishable_…` o anon.
   Cualquier variable VITE_ es pública.
5. En Pages usa la raíz del repositorio, el comando `pnpm build` y el directorio
   de salida `dist`. Define `SITE_URL` con el origen HTTPS real para las URL
   canónicas y el sitemap. Usa `NODE_VERSION=24.22.1` y `PNPM_VERSION=11.25.0`.
   Verifica rutas estáticas, encabezados de public/_headers, CSP, CORS,
   sitemap y redirecciones. La política del sitio compilado admite Supabase por HTTPS.
6. Mantén VITE_ENABLE_KEY_ROTATION=0 hasta revisar criptografía y recuperación.
   El cambio de maestra conserva la clave de datos y no revoca copias antiguas.
   Revisa avisos legales, cuotas, restauración, supervisión y retención antes de publicar.

## Desarrollo

Organiza cada cambio alrededor de una necesidad observable, el caso mínimo que la
reproduce, la solución y su verificación. Extrae lo compartido cuando se repita y
mantén cada archivo de código en 200 líneas como máximo. Prueba también errores,
cancelación, cambios de sesión y aislamiento entre cuentas.
