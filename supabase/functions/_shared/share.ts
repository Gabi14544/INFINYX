import { HttpError, equal } from "../vault-access/protocol.ts";
import {
  validateSelection,
  validateDelivery,
  backend,
  codeProof,
  denied,
  hex,
  id,
  invalid,
  json,
  mac,
  type Payload,
  type ShareConfig,
} from "./request.ts";

type Route = "management" | "access" | "cleanup";
type Rpc = (action: string) => Promise<Payload>;
const objectPath = "/storage/v1/object/";
export function sharing(route: Route, c: ShareConfig, request: typeof fetch = fetch) {
  if (!c.serviceKey || !c.url || !c.anonKey || c.pepper.length < 32 || c.cleanupKey.length < 32 || c.pepper === c.cleanupKey)
    throw Error("Configuración de acceso temporal incompleta.");
  const { api, owner, verify, headers } = backend(c, request);
  async function cleanup(req: Request) {
    if (!equal(req.headers.get("authorization") ?? "", "Bearer " + c.cleanupKey)) throw denied();
    let removed = 0;
    for (let batch = 0; batch < 10; batch++) {
      const pending: { bucket_id: string; name: string }[] = await api("/rest/v1/rpc/share_cleanup", {});
      if (!pending.length) break;
      for (const bucket of ["vault_shares", "vault_inbox"]) {
        const prefixes = pending.filter((o) => o.bucket_id === bucket).map((o) => o.name);
        if (!prefixes.length) continue;
        const res = await request(c.url + objectPath + bucket, {
          method: "DELETE",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes }),
        });
        if (!res.ok) throw new HttpError(503, "Limpieza pendiente.");
        await res.body?.cancel();
        removed += prefixes.length;
      }
    }
    return { removed };
  }
  async function write(req: Request, path: string, size: number) {
    if (!req.body || !Number.isSafeInteger(size) || size < 17 || size > 52428816) throw invalid();
    const bytes = new Uint8Array(size);
    const reader = req.body.getReader();
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > size) {
        await reader.cancel();
        throw invalid();
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== size) throw invalid();
    const res = await request(path, {
      method: "POST",
      headers: { ...headers, "content-type": "application/octet-stream", "x-upsert": "false" },
      body: bytes,
    });
    await res.body?.cancel();
    if (!res.ok) throw new HttpError(503, "No se pudo almacenar la copia cifrada.");
  }
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    const cors: Record<string, string> = { "Cache-Control": "no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" };
    const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: cors });
    try {
      if (origin) {
        if (!c.allowedOrigins.includes(origin) || route === "cleanup") throw denied();
        cors["Access-Control-Allow-Origin"] = origin;
        cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
        cors["Access-Control-Allow-Headers"] = "authorization, apikey, content-type, x-share-session";
      }
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
      if (req.method !== "POST") throw invalid();
      if (route === "cleanup") return reply(await cleanup(req));
      const q = new URL(req.url).searchParams;
      const op = q.get("op") ?? "";
      const manage = route === "management";
      const actions = manage
        ? ["create", "list", "put", "activate", "fail", "revoke", "receive", "reject"]
        : ["enter", "status", "get", "reserve", "send", "exit"];
      if (!actions.includes(op)) throw invalid();
      const actor = manage ? await owner(req) : null;
      const binary = op === "put" || op === "send";
      const p: Payload = binary ? { link: q.get("link"), item: q.get("item") } : await json(req);
      const link = op === "list" ? null : id(p.link);
      p.link = link;
      const item = ["get", "receive", "reserve", "send", "reject", "put"].includes(op) ? id(p.item) : null;
      p.item = item;
      if (op === "create" || op === "enter") p.verifier = await codeProof(p, c.pepper);
      if (op === "create") validateSelection(p);
      if (op === "reserve") validateDelivery(p);
      if (op === "create") await verify(actor!, p.password);
      delete p.password;
      delete p.code;
      delete p.proof;
      let token = "";
      if (!manage) {
        if (op === "enter") {
          token = hex(crypto.getRandomValues(new Uint8Array(32)));
          const ip = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
          p.network = await mac(c.pepper, "ip:" + ip);
          p.site = await mac(c.pepper, "origin:" + (origin || "unknown"));
        } else {
          token = req.headers.get("x-share-session") ?? "";
          if (!/^[a-f0-9]{64}$/.test(token)) throw denied();
        }
      }
      const token_hash = manage ? null : await mac(c.pepper, "session:" + token);
      const call: Rpc = async (action) => {
        const result = manage
          ? await api("/rest/v1/rpc/share_owner", { actor, op: action, p })
          : await api("/rest/v1/rpc/share_guest", { op: action, token_hash, p });
        if (result.error === "closed") throw new HttpError(410, "Este acceso ya no está disponible.");
        if (result.error === "limit") throw new HttpError(409, "Se alcanzó el límite de entrega.");
        if (result.error === "limited") throw new HttpError(429, "Demasiados intentos. Esperá 15 minutos.");
        if (result.error) throw denied();
        return result;
      };
      const data = await call(op);
      const bucket = op === "put" || op === "get" ? "vault_shares" : "vault_inbox";
      const path = c.url + objectPath + bucket + "/" + link + "/" + item;
      if (binary) {
        try {
          await write(req, path, Number(data.bytes) + 16);
          return reply(await call(manage ? "stored" : "delivered"));
        } catch (e) {
          if (!manage) await call("abort").catch(() => {});
          throw e;
        }
      }
      if (op === "get" || op === "receive") {
        const file = await request(path, { headers });
        if (!file.ok || !file.body) throw denied();
        return new Response(file.body, { headers: { ...cors, "Content-Type": "application/octet-stream" } });
      }
      return reply(op === "enter" ? { ...data, token } : data);
    } catch (e) {
      return e instanceof HttpError
        ? reply({ error: e.message }, e.status)
        : reply({ error: "Servicio temporalmente no disponible." }, 503);
    }
  };
}
