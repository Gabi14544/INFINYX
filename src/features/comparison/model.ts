import type { VaultDocument } from "../../shared/types";
import { computeSHA256, decryptMetadata } from "../../core/crypto/vaultCrypto";
import { splitFolderAndFileName } from "../vault/utils/folderUpload";

export type Version = {
  id: string;
  document: string;
  name: string;
  number: number;
  date: string;
  size: number;
  hash: string;
  fileName: string;
  iv: string;
  path: string;
};
export function compare(a: Version, b: Version) {
  if (a.id === b.id) return "same";
  if (![a, b].every((v) => /^[0-9a-f]{64}$/i.test(v.hash))) return "invalid";
  return a.hash.toLowerCase() === b.hash.toLowerCase() ? "equal" : "different";
}
export async function versions(docs: VaultDocument[], vault?: { user: { id: string }; vaultKey: CryptoKey; check: () => void }) {
  const rows: Version[] = [];
  for (const doc of docs) {
    if (!vault) {
      for (let number = doc.versionCount; number > 0; number--) {
        const sample = "INFINYX/demo/" + doc.id + "/" + (number === 3 ? 1 : number);
        const hash = await computeSHA256(new TextEncoder().encode(sample).buffer);
        rows.push({
          id: doc.id + "-" + number,
          document: doc.id,
          name: doc.name,
          number,
          date: doc.updatedAt,
          size: doc.latestVersion!.file_size,
          hash,
          fileName: doc.name,
          iv: "",
          path: "",
        });
      }
      continue;
    }
    for (const v of [...(doc.history ?? (doc.latestVersion ? [doc.latestVersion] : []))].reverse()) {
      vault.check();
      const row = {
        id: v.id,
        document: doc.id,
        name: doc.name,
        number: v.version_number,
        date: v.created_at,
        iv: v.iv,
        path: v.storage_path,
      };
      try {
        const m = await decryptMetadata(v.encrypted_metadata, vault.vaultKey, {
          userId: vault.user.id,
          documentId: doc.id,
          versionNumber: v.version_number,
        });
        const fileName = m.folder ? m.name + ".zip" : splitFolderAndFileName(m.name).baseName;
        rows.push({ ...row, size: m.size, hash: m.sha256, fileName });
      } catch {
        rows.push({ ...row, size: 0, hash: "", fileName: "" });
      }
    }
  }
  vault?.check();
  return rows;
}
