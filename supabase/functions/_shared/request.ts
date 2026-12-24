import { HttpError, UUID, type GatewayConfig, verifier, equal } from "../vault-access/protocol.ts";

export interface ShareConfig extends GatewayConfig {
  pepper: string;
  cleanupKey: string;
}
export type Payload = Record<string, unknown>;
export const invalid = () => new HttpError(400, "Solicitud inválida.");
export const denied = () => new HttpError(403, "Acceso no disponible. Verificá el enlace y el código.");
export function id(value: unknown) {
  if (typeof value !== "string" || !UUID.test(value)) throw invalid();
  return value.toLowerCase();
}
export async function json(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw invalid();
  const decoder = new TextDecoder();
  let raw = "",
    count = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((count += value.length) > 4_194_304) {
      await reader.cancel();
      throw new HttpError(413, "Selección demasiado grande. Dividila en enlaces más pequeños.");
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(raw + decoder.decode());
    if (!data || Array.isArray(data) || typeof data !== "object") throw invalid();
    return data as Payload;
  } catch {
    throw invalid();
  }
}
const encode = (s: string) => new TextEncoder().encode(s);
export function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
export async function mac(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encode(value))));
}
export async function codeProof(p: Payload, secret: string) {
  if (typeof p.code !== "string" || !/^\d{8}$/.test(p.code) || typeof p.proof !== "string" || !/^[0-9a-f]{64}$/.test(p.proof))
    throw invalid();
  return mac(secret, JSON.stringify(["enter", p.link, p.proof, p.code]));
}

export function backend(c: ShareConfig, request: typeof fetch) {
  const headers = { apikey: c.serviceKey, authorization: "Bearer " + c.serviceKey };
  async function api(path: string, body?: unknown, auth?: string) {
    const res = await request(c.url + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { ...(auth ? { apikey: c.anonKey, authorization: auth } : headers), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const { message } = await res.json().catch(() => ({}));
      if (message === "share_quota") throw new HttpError(409, "Espacio insuficiente en la bóveda.");
      if (message === "share_stale") throw new HttpError(409, "La biblioteca cambió. Actualizá antes de compartir.");
      if (auth || message === "denied") throw denied();
      throw new HttpError(503, "No se pudo completar la operación.");
    }
    return res.json();
  }
  async function owner(req: Request) {
    const auth = req.headers.get("authorization");
    if (!auth?.startsWith("Bearer ")) throw denied();
    const user = await api("/auth/v1/user", undefined, auth);
    if ((await api("/rest/v1/rpc/vault_factor_ok", {}, auth)) !== true) throw denied();
    return id(user.id);
  }
  async function verify(actor: string, password: unknown) {
    if (typeof password !== "string" || !password || password.length > 1024) throw invalid();
    if ((await api("/rest/v1/rpc/reserve_vault_attempt", { p_user_id: actor })) !== true)
      throw new HttpError(429, "Demasiados intentos. Esperá un minuto.");
    const [cred] = await api("/rest/v1/vault_credentials?user_id=eq." + actor + "&select=salt,verifier");
    if (!cred || !equal(await verifier(password, cred.salt), cred.verifier))
      throw new HttpError(403, "Revisá tu contraseña de descarga en Seguridad.");
  }
  return { api, owner, verify, headers };
}

function integer(n: unknown, low: number, high: number): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= low && n <= high;
}
function text(value: unknown, low: number, high: number) {
  return typeof value === "string" && value.length >= low && value.length <= high;
}
export function validateSelection(p: Payload) {
  if (
    !integer(p.minutes, 1, 1440) ||
    !integer(p.files, 0, 20) ||
    !integer(p.bytes, 0, 524288000) ||
    !integer(p.revision, 0, 2147483647) ||
    !text(p.title, 30, 1200) ||
    !Array.isArray(p.items) ||
    (!p.files && !p.items.length) ||
    Boolean(p.files) !== Boolean(p.bytes)
  )
    throw invalid();
  if (p.files && (!text(p.recipient, 100, 3000) || !text(p.sealed, 100, 6000))) throw invalid();
  const seen = new Set<string>();
  for (const item of p.items) {
    const version = id(item?.id);
    if (seen.has(version) || !integer(item.bytes, 1, 52428800) || !text(item.meta, 30, 32768)) throw invalid();
    seen.add(version);
  }
}
export function validateDelivery(p: Payload) {
  if (!integer(p.bytes, 1, 52428800) || !text(p.meta, 30, 32768) || !text(p.wrapped, 512, 512)) throw invalid();
}
