# Seguridad de INFINYX

## Alcance de la beta

La rama de ensayo evalúa la beta 3.1. Utiliza datos de prueba
y guarda copias independientes. Las pruebas automatizadas cubren escenarios
concretos y no equivalen a una auditoría criptográfica independiente.

## Informar de un problema

Si GitHub muestra **Security → Report a vulnerability** en este repositorio,
envía el informe por esa vía privada. Si la opción no está disponible, solicita
un canal privado al responsable del repositorio. Si necesitas abrir un issue
público para pedir ese canal, limita el mensaje a la solicitud de contacto.

Comparte en privado la versión o commit, el entorno, el resultado observado,
el impacto y pasos de reproducción con datos ficticios. Omite contraseñas,
claves de recuperación, códigos TOTP, tokens, enlaces firmados y datos personales.
Revisa las capturas y los registros antes de compartirlos.

## Para quien administra el servicio

- Mantén las claves con privilegios exclusivamente en el servidor. Cualquier
  variable `VITE_*` se incorpora al cliente. Revoca las credenciales expuestas.
- Limita `VAULT_ALLOWED_ORIGINS` a los orígenes exactos que controles. Revisa
  también las redirecciones de Auth y las políticas de acceso por fila.
- La función `vault-access` valida el token con Auth y comprueba el segundo factor
  antes de usar permisos de servicio. Prueba la función desplegada con cuentas
  de ensayo después de actualizarla.
- Mantén `VITE_ENABLE_KEY_ROTATION=0` hasta revisar la recuperación y la rotación
  de la clave maestra. El cambio de la contraseña de descarga funciona por separado.
- Protege los registros y limita su retención. Ensaya la restauración de la base
  y los objetos de Storage antes de aplicar migraciones.
- Exige revisión del código y de los cambios de permisos antes de publicar.
  Las pruebas de integración de GitHub usan una base local efímera.

## Para quien utiliza la bóveda

Conserva la contraseña maestra y la de descarga en un gestor de contraseñas.
Bloquea la bóveda al dejar el dispositivo y cierra la sesión en equipos compartidos.
Las copias abiertas localmente producen un ZIP sin cifrar. Guárdalo solo en un
equipo de confianza. Si sospechas que tu sesión está comprometida, cierra las
demás sesiones y contacta con la persona responsable del servicio.

## Accesos temporales en pruebas

Usá un proyecto separado. Mantené los secretos de servidor fuera del cliente.
Enviá el enlace y su código por canales distintos. Cualquiera que posea ambos
podrá ejercer los permisos hasta la revocación o el vencimiento. Evitá acortadores,
analítica de sesión y registros de cuerpos o cabeceras de autorización.
La revocación impide solicitudes posteriores. Una transferencia ya autorizada puede
completarse y las copias descargadas permanecen en el dispositivo del destinatario.

La bóveda no analiza el contenido de las entregas en el servidor. Considerá los
archivos recibidos como datos de terceros. Comprobá el origen antes de abrirlos.
Supervisá la [limpieza periódica y sus límites](docs/acceso-temporal.md).
