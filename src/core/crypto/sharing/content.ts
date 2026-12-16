import { computeSHA256 } from "../vaultCrypto.ts";
import { bufferToHex, hexToBuffer, MAX_VAULT_FILE_SIZE_BYTES } from "../derivation.ts";
import { open, seal } from "./keys.ts";

export type Info = { name: string; size: number; hash: string; version: number };
export type SharedFile = Info & { iv: string; id: string; link: string };
export function safeName(input: string) {
  const name = input.trim().normalize("NFC");
  if (
    !name ||
    name.length > 1024 ||
    name === "." ||
    name === ".." ||
    /[\\/\u202a-\u202e\u2066-\u2069]/u.test(name) ||
    Array.from(name).some((c) => c.charCodeAt(0) < 32)
  )
    throw Error("Usá un nombre de archivo válido, sin rutas.");
  return name;
}
export async function pack(key: CryptoKey, link: string, id: string, info: Info) {
  const iv = bufferToHex(crypto.getRandomValues(new Uint8Array(12)).buffer);
  const file = { ...info, iv, link, id };
  return { file, meta: await seal(key, "meta/" + link + "/" + id, file) };
}
export async function unpack(key: CryptoKey, link: string, row: { id: string; size: number; meta: string }): Promise<SharedFile> {
  const data = (await open(key, "meta/" + link + "/" + row.id, row.meta)) as SharedFile;
  if (
    !data ||
    data.id !== row.id ||
    data.link !== link ||
    data.size !== row.size ||
    !Number.isSafeInteger(data.size) ||
    data.size < 1 ||
    data.size > MAX_VAULT_FILE_SIZE_BYTES ||
    typeof data.name !== "string" ||
    typeof data.hash !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.hash) ||
    typeof data.iv !== "string" ||
    !/^[a-f0-9]{24}$/.test(data.iv) ||
    ![1, 2, 3].includes(data.version)
  )
    throw Error("Metadatos inválidos.");
  return { ...data, name: safeName(data.name) };
}
function algorithm(file: SharedFile) {
  return {
    name: "AES-GCM",
    iv: hexToBuffer(file.iv),
    additionalData: new TextEncoder().encode("file/" + file.link + "/" + file.id + "/" + file.version),
  };
}
export function encryptFile(key: CryptoKey, file: SharedFile, data: ArrayBuffer) {
  if (data.byteLength !== file.size) throw Error("Tamaño incorrecto.");
  return crypto.subtle.encrypt(algorithm(file), key, data);
}
export async function decryptFile(key: CryptoKey, file: SharedFile, cipher: ArrayBuffer) {
  if (cipher.byteLength !== file.size + 16) throw Error("Tamaño incorrecto.");
  const data = await crypto.subtle.decrypt(algorithm(file), key, cipher);
  if ((await computeSHA256(data)) !== file.hash) {
    new Uint8Array(data).fill(0);
    throw Error("No se pudo verificar la integridad.");
  }
  return data;
}
