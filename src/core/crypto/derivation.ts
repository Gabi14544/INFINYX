/** Version 2: Web Crypto only. No legacy or unauthenticated decryption. */
export const KDF_ITERATIONS = 600_000;
export const MAX_VAULT_FILE_SIZE_BYTES = 50 * 1024 * 1024;

export function bufferToHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function hexToBuffer(hex: string): ArrayBuffer {
  if (!hex || hex.length % 2 || !/^[0-9a-f]+$/i.test(hex)) throw new Error("Hexadecimal inválido.");
  return Uint8Array.from(hex.match(/../g)!, (b) => Number.parseInt(b, 16)).buffer;
}
export function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
export function base64ToBuffer(value: string): ArrayBuffer {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0)).buffer;
}
async function passwordMaterial(password: string, usage: KeyUsage): Promise<CryptoKey> {
  if (!password) throw new Error("La contraseña no puede estar vacía.");
  const encoded = new TextEncoder().encode(password);
  try {
    return await crypto.subtle.importKey("raw", encoded, "PBKDF2", false, [usage]);
  } finally {
    encoded.fill(0);
  }
}
export async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  if (salt.length !== 32) throw new Error("La sal de bóveda debe tener 32 bytes.");
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: KDF_ITERATIONS, hash: "SHA-256" },
    await passwordMaterial(passphrase, "deriveKey"),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function deriveAuthPassword(email: string, passphrase: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) throw new Error("Email vacío.");
  const salt = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`infinyx:auth:v2:${normalized}`));
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: KDF_ITERATIONS, hash: "SHA-256" },
    await passwordMaterial(passphrase, "deriveBits"),
    256,
  );
  return `iv2_${bufferToHex(bits)}`;
}
