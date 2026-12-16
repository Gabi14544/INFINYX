import { computeSHA256, MAX_VAULT_FILE_SIZE_BYTES } from "../../core/crypto/vaultCrypto";
import { linkKeys, senderKey } from "../../core/crypto/sharing/keys";
import { pack, unpack, safeName, encryptFile, decryptFile, type SharedFile } from "../../core/crypto/sharing/content";
import { call } from "../sharing/api";

type Grant = {
  token: string;
  expires: string;
  now: string;
  recipient: string | null;
  files: number;
  bytes: number;
  items: { id: string; meta: string; size: number }[];
};
export type Session = Omit<Grant, "items"> & { items: SharedFile[]; link: string; key: CryptoKey; deadline: number };

async function view(data: Grant, link: string, key: CryptoKey): Promise<Session> {
  const deadline = performance.now() + Date.parse(data.expires) - Date.parse(data.now);
  const items = await Promise.all(data.items.map(async (row) => unpack(key, link, row)));
  return { ...data, link, key, items, deadline };
}
export async function enter(fragment: string, code: string) {
  const [link, secret, extra] = fragment.split(".");
  if (!link || !secret || extra !== undefined) throw Error("Abrí el enlace completo que te enviaron.");
  const { key, proof } = await linkKeys(link, secret);
  const data = await call<Grant>("enter", { link, proof, code });
  return view(data, link, key);
}
export async function refresh({ link, token, key }: Session, signal: AbortSignal) {
  const data = await call<Grant>("status", { link }, { token, signal });
  return view({ ...data, token }, link, key);
}
export async function download({ link, token, key, deadline }: Session, file: SharedFile, signal: AbortSignal) {
  const data = await call<ArrayBuffer>("get", { link, item: file.id }, { token, size: file.size, signal });
  const bytes = await decryptFile(key, file, data);
  try {
    signal.throwIfAborted();
    if (performance.now() >= deadline) throw Error("El acceso venció.");
    const anchor = document.createElement("a");
    anchor.href = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
    anchor.download = file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 2000);
  } finally {
    new Uint8Array(bytes).fill(0);
  }
}
export async function upload(session: Session, file: File, signal: AbortSignal) {
  const { link, token, recipient } = session;
  if (!recipient || !file.size || file.size > MAX_VAULT_FILE_SIZE_BYTES) throw Error("Seleccioná archivos de 1 byte a 50 MiB.");
  const name = safeName(file.name);
  const item = crypto.randomUUID();
  const { wrapped, key } = await senderKey(link, item, session.key, recipient);
  const bytes = await file.arrayBuffer();
  try {
    signal.throwIfAborted();
    const info = { name, hash: await computeSHA256(bytes), size: file.size, version: 1 };
    const box = await pack(key, link, item, info);
    const body = await encryptFile(key, box.file, bytes);
    await call("reserve", { link, item, wrapped, meta: box.meta, bytes: file.size }, { signal, token });
    await call("send", { link, item }, { signal, token, body });
  } finally {
    new Uint8Array(bytes).fill(0);
  }
}
