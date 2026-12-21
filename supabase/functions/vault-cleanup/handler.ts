import { HttpError, UUID_PATTERN, equal } from "../vault-access/protocol.ts";

export interface CleanupConfig {
  url: string;
  serviceKey: string;
  cleanupSecret: string;
}

const OBJECT_PATH = new RegExp(`^${UUID_PATTERN}/${UUID_PATTERN}/${UUID_PATTERN}\\.enc$`, "i");

export function createCleanupHandler(config: CleanupConfig, request: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
    try {
      if (req.method !== "POST") throw new HttpError(405, "Método no permitido.");
      const auth = req.headers.get("authorization") ?? "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      if (!token || !equal(token, config.cleanupSecret)) throw new HttpError(401, "No autorizado.");

      const api = async <T>(path: string, method = "GET", payload?: unknown): Promise<T> => {
        const response = await request(`${config.url}${path}`, {
          method,
          headers: {
            apikey: config.serviceKey,
            authorization: `Bearer ${config.serviceKey}`,
            "Content-Type": "application/json",
          },
          ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
        });
        if (!response.ok) throw new HttpError(503, "Error al consultar el almacenamiento.");
        const text = await response.text();
        return (text ? JSON.parse(text) : null) as T;
      };

      const orphans = await api<Array<{ path: string; uploaded_at: string }>>("/rest/v1/rpc/unlinked_vault_objects", "POST", {});
      const validPaths = orphans.map((item) => item.path).filter((path) => OBJECT_PATH.test(path));
      let removed = 0;
      for (let offset = 0; offset < validPaths.length; offset += 50) {
        const batch = validPaths.slice(offset, offset + 50);
        // Re-verify none of the paths became linked right before deleting.
        const linked = await api<Array<{ storage_path: string }>>(
          `/rest/v1/document_versions?storage_path=in.(${batch.map((p) => `"${p}"`).join(",")})&select=storage_path`,
        );
        const linkedSet = new Set(linked.map((row) => row.storage_path));
        const toDelete = batch.filter((path) => !linkedSet.has(path));
        if (!toDelete.length) continue;
        await api("/storage/v1/object/vault_files", "DELETE", { prefixes: toDelete });
        removed += toDelete.length;
      }
      return reply({ ok: true, scanned: orphans.length, removed });
    } catch (error) {
      if (error instanceof HttpError) return reply({ error: error.message }, error.status);
      return reply({ error: "No se pudo ejecutar la limpieza." }, 503);
    }
  };
}
