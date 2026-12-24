import { base64ToBuffer, bufferToBase64, bufferToHex, hexToBuffer } from "../derivation.ts";

const bytes = (value: string) => new TextEncoder().encode(value);
const random = (length: number) => crypto.getRandomValues(new Uint8Array(length));
const rsa = { name: "RSA-OAEP", hash: "SHA-256" };
export function newSecret() {
  return bufferToHex(random(32).buffer);
}
export function newCode() {
  // Muestreo uniforme, incluidos los ceros a la izquierda.
  let result = "";
  while (result.length < 8) {
    const n = random(1)[0]!;
    if (n < 250) result += String(n % 10);
  }
  return result;
}

export async function linkKeys(link: string, secret: string) {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error("Enlace incompleto.");
  const root = await crypto.subtle.importKey("raw", hexToBuffer(secret), "HKDF", false, ["deriveKey", "deriveBits"]);
  const info = (purpose: string) => ({ name: "HKDF", hash: "SHA-256", salt: bytes(link), info: bytes("infinyx/share/1/" + purpose) });
  const proof = bufferToHex(await crypto.subtle.deriveBits(info("proof"), root, 256));
  const key = await crypto.subtle.deriveKey(info("content"), root, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { proof, key };
}
export async function seal(key: CryptoKey, context: string, value: unknown) {
  const iv = random(12);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: bytes(context) },
    key,
    bytes(JSON.stringify(value)),
  );
  return bufferToHex(iv.buffer) + ":" + bufferToBase64(encrypted);
}
export async function open(key: CryptoKey, context: string, box: string): Promise<unknown> {
  const [iv, data, extra] = box.split(":");
  if (!iv || iv.length !== 24 || !data || extra !== undefined || box.length > 32768) throw Error("Sobre inválido.");
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: hexToBuffer(iv), additionalData: bytes(context) },
    key,
    base64ToBuffer(data),
  );
  try {
    return JSON.parse(new TextDecoder().decode(raw));
  } finally {
    new Uint8Array(raw).fill(0);
  }
}
async function openKey(key: CryptoKey, ctx: string, box: string) {
  const raw = await open(key, ctx, box);
  if (typeof raw !== "string") throw Error("Clave inválida.");
  return base64ToBuffer(raw);
}
export async function mailbox(link: string, vault: CryptoKey, key: CryptoKey) {
  const pair = await crypto.subtle.generateKey({ ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, [
    "encrypt",
    "decrypt",
  ]);
  const priv = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  try {
    return {
      sealed: await seal(vault, "private/" + link, bufferToBase64(priv)),
      recipient: await seal(key, "public/" + link, bufferToBase64(await crypto.subtle.exportKey("spki", pair.publicKey))),
    };
  } finally {
    new Uint8Array(priv).fill(0);
  }
}
export async function senderKey(link: string, item: string, key: CryptoKey, recipient: string) {
  const pub = await crypto.subtle.importKey("spki", await openKey(key, "public/" + link, recipient), rsa, false, ["encrypt"]);
  const raw = random(32);
  try {
    const wrapped = await crypto.subtle.encrypt({ name: rsa.name, label: bytes(link + "/" + item) }, pub, raw);
    return { wrapped: bufferToBase64(wrapped), key: await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]) };
  } finally {
    raw.fill(0);
  }
}
export async function receiverKey(vault: CryptoKey, delivery: { id: string; link: string; sealed: string; wrapped: string }) {
  const { id, link, sealed, wrapped } = delivery;
  const priv = await openKey(vault, "private/" + link, sealed);
  try {
    const pair = await crypto.subtle.importKey("pkcs8", priv, rsa, false, ["decrypt"]);
    const raw = await crypto.subtle.decrypt({ name: rsa.name, label: bytes(link + "/" + id) }, pair, base64ToBuffer(wrapped));
    try {
      return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
    } finally {
      new Uint8Array(raw).fill(0);
    }
  } finally {
    new Uint8Array(priv).fill(0);
  }
}
