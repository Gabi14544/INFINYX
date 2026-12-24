import {
  type GatewayConfig,
  UUID,
  verifier,
  equal,
  HttpError,
  readBody,
  randomHex,
  sha256Hex,
} from "./protocol.ts";
import { type ApiFn, authorizeAction, handleDelete, handleDownload, verifyPassword } from "./actions.ts";
export { verifier, type GatewayConfig } from "./protocol.ts";

export function createHandler(config: GatewayConfig, request: typeof fetch = fetch) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      Vary: "Origin",
    };
    if (origin && config.allowedOrigins.includes(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
      headers["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-client-info";
      headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    }
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
    try {
      if (origin && !config.allowedOrigins.includes(origin)) throw new HttpError(403, "Origen no autorizado.");
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
      if (req.method !== "POST") throw new HttpError(405, "Método no permitido.");
      const authorization = req.headers.get("authorization");
      if (!authorization?.startsWith("Bearer ")) throw new HttpError(401, "Sesión requerida.");
      const auth = await request(`${config.url}/auth/v1/user`, {
        headers: { authorization, apikey: config.anonKey },
      });
      if (!auth.ok) throw new HttpError(401, "Sesión inválida o expirada.");
      const user: unknown = await auth.json();
      if (!user || typeof user !== "object" || !("id" in user) || typeof user.id !== "string" || !UUID.test(user.id))
        throw new HttpError(401, "Sesión inválida.");
      const userId = user.id;
      const factor = await request(config.url + "/rest/v1/rpc/vault_factor_ok", {
        method: "POST",
        headers: { authorization, apikey: config.anonKey, "Content-Type": "application/json" },
        body: "{}",
      });
      if (!factor.ok || (await factor.json()) !== true) throw new HttpError(403, "Verifica el segundo factor y la configuración.");
      const { action, body } = await readBody(req);
      const api: ApiFn = async <T>(path: string, method = "GET", payload?: unknown, prefer?: string): Promise<T> => {
        const response = await request(`${config.url}${path}`, {
          method,
          headers: {
            apikey: config.serviceKey,
            authorization: `Bearer ${config.serviceKey}`,
            "Content-Type": "application/json",
            ...(prefer ? { Prefer: prefer } : {}),
          },
          ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
        });
        if (!response.ok) throw new HttpError(503, "El backend no pudo completar la operación. Puedes reintentar.");
        const result = await response.text();
        return (result ? JSON.parse(result) : null) as T;
      };
      const kind = action === "status" ? "status" : "secret";
      const allowed = await api<boolean>("/rest/v1/rpc/reserve_vault_attempt", "POST", {
        p_user_id: userId,
        p_kind: kind,
      });
      if (allowed !== true) throw new HttpError(429, "Demasiados intentos. Espera antes de reintentar.");
      if (action === "revoke-tokens") {
        await api("/rest/v1/rpc/revoke_vault_auth_tokens", "POST", { p_user_id: userId });
        return reply({ ok: true });
      }
      const credentials = await api<Array<{ salt: string; verifier: string }>>(
        `/rest/v1/vault_credentials?user_id=eq.${userId}&select=salt,verifier`,
      );
      const stored = credentials[0];
      if (action === "status") return reply({ configured: !!stored });
      if (action === "check-distinct") {
        const candidate = body.password;
        if (typeof candidate !== "string" || candidate.length < 1 || candidate.length > 1024)
          throw new HttpError(400, "Contraseña inválida.");
        if (!stored) return reply({ ok: true, distinct: true });
        const matches = equal(await verifier(candidate, stored.salt), stored.verifier);
        return reply({ ok: true, distinct: !matches });
      }
      if (action === "setup") {
        const password = body.password;
        if (typeof password !== "string" || password.length < 1 || password.length > 1024)
          throw new HttpError(400, "Contraseña inválida.");
        if (stored) throw new HttpError(409, "La contraseña de autorización ya está configurada.");
        if (password.length < 15) throw new HttpError(400, "Usa al menos 15 caracteres.");
        const salt = randomHex(32);
        const hash = await verifier(password, salt);
        // INSERT only: a concurrent setup cannot overwrite the winner.
        await api("/rest/v1/vault_credentials", "POST", { user_id: userId, salt, verifier: hash });
        return reply({ ok: true });
      }
      if (action === "verify") {
        await verifyPassword(api, userId, body.password, stored);
        const authToken = randomHex(32);
        const expiresAt = await api<string>("/rest/v1/rpc/issue_vault_auth_token", "POST", {
          p_user_id: userId,
          p_token_hash: await sha256Hex(authToken),
          p_ttl_seconds: 600,
        });
        return reply({ ok: true, authToken, expiresAt: expiresAt ?? new Date(Date.now() + 600_000).toISOString() });
      }
      if (action === "rotate") {
        const password = await verifyPassword(api, userId, body.password, stored);
        const next = body.next;
        if (typeof next !== "string" || next.length < 15 || next.length > 1024 || password === next)
          throw new HttpError(400, "Usa una contraseña nueva de 15 a 1024 caracteres.");
        const salt = randomHex(32);
        const changed = await api<unknown[]>(
          "/rest/v1/vault_credentials?user_id=eq." + userId + "&salt=eq." + stored!.salt + "&select=user_id",
          "PATCH",
          { salt, verifier: await verifier(next, salt) },
          "return=representation",
        );
        if (changed.length !== 1) throw new HttpError(409, "Conflicto de credenciales.");
        await api("/rest/v1/rpc/revoke_vault_auth_tokens", "POST", { p_user_id: userId });
        return reply({ ok: true });
      }
      await authorizeAction(api, userId, body, stored);
      if (action === "download") return reply(await handleDownload(api, config, userId, body));
      return reply(await handleDelete(api, userId, action, body));
    } catch (error) {
      if (error instanceof HttpError) return reply({ error: error.message }, error.status);
      return reply({ error: "No se pudo completar la operación." }, 503);
    }
  };
}
