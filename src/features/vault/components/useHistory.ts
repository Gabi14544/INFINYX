import { useState, useEffect, useMemo } from "react";
import { decryptMetadata } from "../../../core/crypto/vaultCrypto";
import type { VaultDocument } from "../../../shared/types";
import { activeVault } from "../stores/vaultSession";

export function useHistory(doc: VaultDocument) {
  const rows = useMemo(
    () => [...(doc.history ?? (doc.latestVersion ? [doc.latestVersion] : []))].sort((a, b) => b.version_number - a.version_number),
    [doc.history, doc.latestVersion],
  );
  const [sizes, update] = useState<Record<string, number>>({});
  useEffect(() => {
    let current = true;
    const { user, vaultKey, check } = activeVault();
    async function read() {
      const pairs = await Promise.all(
        rows.map(async (v) => {
          if (v.id === doc.latestVersion?.id) return [v.id, doc.latestVersion.file_size];
          try {
            const meta = await decryptMetadata(v.encrypted_metadata, vaultKey, {
              userId: user.id,
              documentId: doc.id,
              versionNumber: v.version_number,
            });
            return [v.id, meta.size];
          } catch {
            return [v.id, NaN];
          }
        }),
      );
      if (!current) return;
      check();
      update(Object.fromEntries(pairs));
    }
    void read().catch(() => {
      if (current) update({});
    });
    return () => {
      current = false;
    };
  }, [rows, doc.id, doc.latestVersion]);
  return { rows, sizes };
}
