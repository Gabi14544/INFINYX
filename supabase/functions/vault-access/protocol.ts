/** Authenticated gateway. Service credentials never reach the browser. */
export interface GatewayConfig {
  url: string;
  anonKey: string;
  serviceKey: string;
  allowedOrigins: string[];
}
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ITERATIONS = 600_000;
export async function verifier(password: string, salt: string): Promise<string> {
  const bytes = Uint8Array.from(salt.match(/../g)!, (b) => parseInt(b, 16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const result = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes, iterations: ITERATIONS }, key, 256);
  return Array.from(new Uint8Array(result), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function readBody(req: Request) {
  // Bound the streamed request as well as Content-Length; do not trust client headers.
  const reader = req.body?.getReader();
  if (!reader) throw new HttpError(400, "Solicitud vacía.");
  let size = 0;
  let text = "";
  const decoder = new TextDecoder();
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new HttpError(413, "Solicitud demasiado grande.");
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  text += decoder.decode();
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Solicitud inválida.");
  }
  const action = body.action;
  if (!["status", "setup", "verify", "rotate", "download", "delete", "delete-batch"].includes(String(action)))
    throw new HttpError(400, "Acción inválida.");
  return { action, body };
}
