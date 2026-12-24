import { bufferToHex, hexToBuffer, KDF_ITERATIONS, deriveKey, encryptBuffer, decryptBuffer } from "./vaultCrypto";
export type Envelope = { version: 3; primary: string; recovery: string };
type Kind = "primary" | "recovery";
export function randomSecret() {
  return bufferToHex(crypto.getRandomValues(new Uint8Array(32)).buffer);
}
export async function legacyBytes(pass: string, saltHex: string) {
  const salt = hexToBuffer(saltHex);
  if (!pass || salt.byteLength !== 32) throw Error("Parámetros de migración inválidos.");
  const encoded = new TextEncoder().encode(pass);
  try {
    const key = await crypto.subtle.importKey("raw", encoded, "PBKDF2", false, ["deriveBits"]);
    return await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: KDF_ITERATIONS }, key, 256);
  } finally {
    encoded.fill(0);
  }
}
function context(userId: string, kind: Kind) {
  return { userId, documentId: "envelope-v3-" + kind, versionNumber: 3 };
}
async function wrap(data: ArrayBuffer, secret: string, userId: string, kind: Kind) {
  const salt = randomSecret();
  const key = await deriveKey(secret, new Uint8Array(hexToBuffer(salt)));
  const result = await encryptBuffer(data, key, context(userId, kind));
  return [salt, result.iv, bufferToHex(result.cipherBuffer)].join(".");
}
export async function openEnvelope(envelope: Envelope, secret: string, userId: string, kind: Kind) {
  if (envelope?.version !== 3 || !/^([a-f0-9]{64})\.([a-f0-9]{24})\.([a-f0-9]{96})$/.test(envelope[kind]))
    throw Error("Formato inválido.");
  const [salt, iv, encrypted] = envelope[kind].split(".");
  const key = await deriveKey(secret, new Uint8Array(hexToBuffer(salt!)));
  return decryptBuffer(hexToBuffer(encrypted!), key, iv!, context(userId, kind));
}
export async function createEnvelope(raw: ArrayBuffer, pass: string, recovery: string, userId: string): Promise<Envelope> {
  if (raw.byteLength !== 32 || pass.length < 15 || pass.length > 1024 || !/^[a-f0-9]{64}$/.test(recovery) || pass === recovery)
    throw Error("Credenciales inválidas.");
  return { version: 3, primary: await wrap(raw, pass, userId, "primary"), recovery: await wrap(raw, recovery, userId, "recovery") };
}
export function importVaultKey(raw: ArrayBuffer) {
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function unlockEnvelope(envelope: Envelope, pass: string, userId: string) {
  const raw = await openEnvelope(envelope, pass, userId, "primary");
  try {
    return await importVaultKey(raw);
  } finally {
    new Uint8Array(raw).fill(0);
  }
}
