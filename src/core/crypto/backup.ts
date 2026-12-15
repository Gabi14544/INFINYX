import { deriveKey, encryptBuffer, decryptBuffer, hexToBuffer, bufferToHex } from "./vaultCrypto";
const context = { userId: "offline", documentId: "infinyx-backup-v3", versionNumber: 3 };
const magic = new TextEncoder().encode("IVX3");
export async function sealBackup(zip: ArrayBuffer, password: string) {
  if (password.length < 15 || password.length > 1024) throw Error("Usa entre 15 y 1024 caracteres.");
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const key = await deriveKey(password, salt);
  const { iv, cipherBuffer } = await encryptBuffer(zip, key, context);
  return new Blob([magic, salt, hexToBuffer(iv), cipherBuffer], { type: "application/octet-stream" });
}
export async function restoreBackup(data: ArrayBuffer, password: string) {
  if (data.byteLength < 64 || !magic.every((n, i) => new Uint8Array(data)[i] === n)) throw Error("Copia inválida.");
  const key = await deriveKey(password, new Uint8Array(data.slice(4, 36)));
  return decryptBuffer(data.slice(48), key, bufferToHex(data.slice(36, 48)), context);
}
