import { bufferToHex, hexToBuffer } from "../derivation.ts";

const UUID_HEX = /^[0-9a-f]{32}$/i;
const SECRET_HEX = /^[0-9a-f]{64}$/i;
const COMPACT_FRAGMENT = /^[A-Za-z0-9_-]{64}$/;
const INVALID_MESSAGE = "Abrí el enlace completo que te enviaron.";

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodeShareFragment(link: string, secret: string): string {
  const compactLink = link.replace(/-/g, "");
  if (!UUID_HEX.test(compactLink) || !SECRET_HEX.test(secret)) {
    throw Error("No se pudo codificar el enlace temporal.");
  }
  const combined = new Uint8Array(48);
  combined.set(new Uint8Array(hexToBuffer(compactLink)), 0);
  combined.set(new Uint8Array(hexToBuffer(secret)), 16);
  return bytesToBase64Url(combined);
}

export function decodeShareFragment(fragment: string): { link: string; secret: string } {
  if (!fragment) throw Error(INVALID_MESSAGE);
  if (fragment.includes(".")) {
    const [link, secret, extra] = fragment.split(".");
    if (!link || !secret || extra !== undefined) throw Error(INVALID_MESSAGE);
    return { link, secret };
  }
  if (!COMPACT_FRAGMENT.test(fragment)) throw Error(INVALID_MESSAGE);
  let bytes: Uint8Array;
  try {
    bytes = base64UrlToBytes(fragment);
  } catch {
    throw Error(INVALID_MESSAGE);
  }
  if (bytes.length !== 48) throw Error(INVALID_MESSAGE);
  const uuidHex = bufferToHex(bytes.slice(0, 16).buffer);
  const link = `${uuidHex.slice(0, 8)}-${uuidHex.slice(8, 12)}-${uuidHex.slice(12, 16)}-${uuidHex.slice(16, 20)}-${uuidHex.slice(20)}`;
  const secret = bufferToHex(bytes.slice(16, 48).buffer);
  return { link, secret };
}
