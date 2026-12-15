const messages = new Map([
  ["Acción inválida.", "El servidor aún no admite el cambio de contraseña. Actualiza la función vault-access en Supabase."],
  ["Contraseña de autorización incorrecta.", "La contraseña de descarga actual es incorrecta."],
  ["Conflicto de credenciales.", "La contraseña cambió en otra sesión. Comprueba la clave vigente antes de continuar."],
  ["Sesión inválida o expirada.", "Tu sesión caducó. Vuelve a iniciar sesión."],
  ["Demasiados intentos. Espera un minuto.", "Demasiados intentos. Espera un minuto."],
  ["Verifica el segundo factor y la configuración.", "Comprueba el segundo factor y vuelve a iniciar sesión."],
]);

const localErrors = new Set([
  "Introduce la contraseña de descarga actual.",
  "La nueva contraseña debe tener entre 15 y 1024 caracteres.",
  "Elige una contraseña distinta de la actual.",
  "La contraseña de descarga debe ser distinta de tu contraseña maestra.",
  "Elige una contraseña distinta de la maestra.",
  "No se pudo comprobar la configuración de la bóveda.",
  "La bóveda está bloqueada.",
]);

export function downloadChangeError(cause: unknown) {
  const message = cause instanceof Error ? cause.message : "";
  if (localErrors.has(message)) return message;
  return (
    messages.get(message) ??
    "No se pudo confirmar el cambio. Conserva ambas contraseñas y comprueba la nueva en una descarga antes de reintentar."
  );
}
