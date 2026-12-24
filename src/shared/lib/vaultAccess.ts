import { supabase } from "./supabase";

export class AuthorizationRateLimit extends Error {}

export async function vaultAccess<T>(
  action: string,
  password?: string,
  extra: Record<string, string | string[]> = {},
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const statusError =
    "No se pudo consultar si existe una contraseña de descarga y eliminación. El servicio de autorización no está disponible desde esta dirección. Revisa la conexión o utiliza la dirección principal del sitio y reintenta.";
  const body = password === undefined ? { action, ...extra } : { action, password, ...extra };
  const result = await (async () => {
    try {
      const request = supabase.functions.invoke("vault-access", { body, signal: controller.signal });
      if (action !== "status" && action !== "rotate") return await request;
      // A timed-out rotation may have reached the server. Never retry it automatically.
      const rotating = action === "rotate";
      return await Promise.race([
        request,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(rotating ? "Cambio sin confirmar." : statusError));
            controller.abort();
          }, rotating ? 25_000 : 12_000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  })();
  const { data, error } = result;
  if (error) {
    let message =
      action === "status"
        ? statusError
        : "No se pudo conectar con el servicio de autorización. Comprueba tu conexión y la dirección del sitio.";
    if ("context" in error && error.context instanceof Response) {
      try {
        const parsed: unknown = await error.context.json();
        if (parsed && typeof parsed === "object" && "error" in parsed && typeof parsed.error === "string")
          message = parsed.error;
      } catch {
        /* generic message */
      }
    }
    if ("context" in error && error.context instanceof Response && error.context.status === 429) throw new AuthorizationRateLimit(message);
    throw new Error(message);
  }
  if (
    !data ||
    typeof data !== "object" ||
    (action === "status"
      ? typeof data.configured !== "boolean"
      : action === "download"
        ? typeof data.url !== "string"
        : action === "check-distinct"
          ? data.ok !== true || typeof data.distinct !== "boolean"
          : data.ok !== true)
  ) {
    throw new Error("Respuesta de autorización inválida.");
  }
  if (
    action === "delete-batch" &&
    (!Array.isArray(data.deletedIds) ||
      !Array.isArray(data.failedIds) ||
      [...data.deletedIds, ...data.failedIds].some((id) => typeof id !== "string"))
  ) {
    throw new Error("Respuesta de borrado inválida.");
  }
  return data as T;
}
