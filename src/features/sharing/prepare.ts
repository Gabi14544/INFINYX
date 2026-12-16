import { newCode, newSecret, linkKeys, mailbox, seal } from "../../core/crypto/sharing/keys";
import { pack, encryptFile, safeName } from "../../core/crypto/sharing/content";
import { AuthorizationRateLimit } from "../../shared/lib/vaultAccess";
import { readVerified } from "../vault/stores/downloads";
import { activeVault } from "../vault/stores/vaultSession";
import type { Version } from "../comparison/model";
import { manage } from "./owner";
export type Options = { name: string; minutes: number; files: number; bytes: number; selection: Version[]; revision: number };
export type Receipt = { href: string; code: string; expires: string };
async function retryDownload(read: () => Promise<ArrayBuffer>, signal: AbortSignal) {
  try {
    return await read();
  } catch (error) {
    if (!(error instanceof AuthorizationRateLimit)) throw error;
    signal.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, 61000);
      signal.addEventListener("abort", abort, { once: true });
    });
    return read();
  }
}

export async function prepare(
  options: Options,
  password: string,
  signal: AbortSignal,
  progress: (done: number) => void,
): Promise<Receipt> {
  const vault = activeVault();
  const check = () => {
    signal.throwIfAborted();
    vault.check();
  };
  const { name, minutes, files, bytes, selection, revision } = options;
  if (!name.trim() || (!files && !selection.length) || selection.some((v) => !v.hash))
    throw Error("Revisá los permisos y versiones.");
  const link = crypto.randomUUID(),
    secret = newSecret(),
    code = newCode();
  const { key, proof } = await linkKeys(link, secret);
  const keys = files ? await mailbox(link, vault.vaultKey, key) : {};
  const title = await seal(vault.vaultKey, "title/" + link, name);
  const prepared = [];
  for (const row of selection) {
    check();
    const info = { name: safeName(row.fileName), size: row.size, hash: row.hash, version: row.number };
    prepared.push({ ...(await pack(key, link, row.id, info)), row });
  }
  const items = prepared.map(({ meta, row }) => ({ id: row.id, bytes: row.size, meta }));
  check();
  try {
    await manage("create", { link, proof, code, password, title, minutes, files, bytes, revision, items, ...keys }, { signal });
    let count = 0;
    for (const { file, row } of prepared) {
      check();
      const plain = await retryDownload(
        () =>
          readVerified(
            {
              documentId: row.document,
              versionId: row.id,
              versionNumber: row.number,
              storagePath: row.path,
              iv: row.iv,
              sha256Hash: row.hash,
              fileName: row.fileName,
              mimeType: "application/octet-stream",
            },
            vault.vaultKey,
            password,
            signal,
          ),
        signal,
      );
      try {
        check();
        const body = await encryptFile(key, file, plain);
        check();
        await manage("put", { link, item: row.id }, { body, signal });
        progress(++count);
      } finally {
        new Uint8Array(plain).fill(0);
      }
    }
    check();
    const { expires } = await manage<{ expires: string }>("activate", { link }, { signal });
    check();
    return { href: location.origin + "/compartir/#" + link + "." + secret, code, expires };
  } catch (error) {
    await manage("fail", { link }).catch(() => manage("revoke", { link }).catch(() => {}));
    throw error;
  }
}
