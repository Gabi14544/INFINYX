# Historial de cambios

## 3.1.0-beta.1 · En pruebas

- Comparación local de huellas por documento y versión, con selección de ambos lados.
- Enlaces temporales con código, permisos separados, revocación y copias cifradas.
- Bandeja privada con aceptación como documento o versión y rechazo explícito.
- Actividad, cuotas, cuatro migraciones y tres funciones de Supabase para ensayo.
- Pruebas de criptografía, permisos, PostgreSQL, navegador y Supabase local.

## 3.0.0-beta.1

La primera beta reúne los cambios probados en las candidatas 3.0.0-rc.1 y
3.0.0-rc.2. Está destinada a evaluaciones con documentos de prueba.

### Biblioteca y documentos

- Biblioteca cifrada con carpetas, etiquetas, favoritos, recientes y papelera.
- Detección de cambios simultáneos y sincronización entre pestañas.
- Búsqueda por nombre, etiqueta o huella con filtros de fecha, tamaño, tipo y versión.
- Vista previa de contenido compatible e historial de hasta tres versiones.
- Actividad agrupada por día, con filtros y paginación.
- Exportación de copias cifradas desde Ajustes y apertura local de copias.

### Acceso y seguridad

- Si Supabase identifica una cuenta existente, el registro vuelve al inicio de sesión.
- Cambio de contraseña de descarga con validación, aviso de resultado e
  invalidación de la autorización guardada en la pestaña.
- Configuración de autenticador TOTP, consulta de sesiones y bloqueo por inactividad.
- La rotación de la clave maestra y la recuperación experimental permanecen
  desactivadas de forma predeterminada.

### Sitio y validación

- Portada estática, páginas de ayuda, sitemap y demo sin credenciales.
- Correcciones del foco en el buscador y los diálogos, y mejoras de diseño móvil.
- Un flujo de GitHub Actions con comprobaciones de calidad, navegadores e integración local.

### Actualización desde v2

Revisa las [instrucciones de migración](README.md#si-faltan-las-carpetas-o-los-favoritos).
Comprueba el historial y el esquema antes de aplicar las migraciones de biblioteca,
segundo factor y operaciones. Si se aplicaron desde el editor SQL, verifica el
estado real antes de usar la CLI para evitar repetirlas.

La función de Supabase requiere los tres archivos de
[`vault-access`](supabase/functions/vault-access). El cambio de contraseña de
descarga requiere la operación `rotate`. Comprueba el origen permitido de la
aplicación y el alta con correo en el entorno de destino.
