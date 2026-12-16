import { readPublicConfig } from "../../shared/lib/config";
import { readBoundedResponse } from "../../shared/lib/boundedDownload";
export const enabled = import.meta.env.VITE_ENABLE_SHARING === "1";
export class AccessError extends Error {
  readonly status: number;
  constructor(status: number, reason: string) {
    super(reason);
    this.status = status;
  }
}
export const reason = (e: unknown) =>
  e instanceof Error && !(e instanceof DOMException) ? e.message : "Operación interrumpida o datos inválidos.";
type RequestOptions = { token?: string; owner?: string; signal?: AbortSignal; body?: ArrayBuffer; size?: number };
export async function call<T>(action: string, params: Record<string, unknown>, options: RequestOptions = {}): Promise<T> {
  if (!enabled) throw Error("Acceso temporal desactivado.");
  const config = readPublicConfig(import.meta.env);
  const { token, owner, body, size, signal } = options;
  const query = new URLSearchParams({ op: action });
  if (body) {
    query.set("item", String(params.item));
    query.set("link", String(params.link));
  }
  const route = owner ? "share-management" : "share-access";
  const res = await fetch(config.url + "/functions/v1/" + route + "?" + query, {
    method: "POST",
    signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(body || size ? 150000 : 30000)]),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    redirect: "error",
    headers: {
      apikey: config.key,
      "Content-Type": body ? "application/octet-stream" : "application/json",
      ...(owner ? { authorization: "Bearer " + owner } : {}),
      ...(token ? { "x-share-session": token } : {}),
    },
    body: body ?? JSON.stringify(params),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new AccessError(res.status, typeof data.error === "string" ? data.error : "No se pudo completar la operación.");
  }
  if (size !== undefined) return (await readBoundedResponse(res, size + 16)) as T;
  return await res.json();
}
export function remaining(until: string, now: number) {
  const n = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map((x) => String(x).padStart(2, "0")).join(":");
}
