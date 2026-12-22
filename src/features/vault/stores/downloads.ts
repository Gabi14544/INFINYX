import { computeSHA256, decryptBuffer, MAX_VAULT_FILE_SIZE_BYTES } from "../../../core/crypto/vaultCrypto";
import { readBoundedResponse } from "../../../shared/lib/boundedDownload";
import { vaultAccess } from "../../../shared/lib/vaultAccess";
import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import type { VaultVersionDescriptor } from "../../../shared/types";
import { activeVault, downloadAuthToken, message, type VaultActions, type GetVault, type SetVault } from "./vaultSession";
export async function readVerified(
  version: VaultVersionDescriptor,
  suppliedKey: CryptoKey,
  password?: string,
  signal?: AbortSignal,
  authToken?: string,
) {
  const { user, vaultKey, check } = activeVault();
  if (suppliedKey !== vaultKey) throw new Error("Clave de otra sesión.");
  // The server resolves ownership/path and verifies the authorization token (or explicit password) on EVERY request.
  const result =
    authToken !== undefined
      ? await vaultAccess<{ url: string }>("download", undefined, { versionId: version.versionId, authToken })
      : password !== undefined
        ? await vaultAccess<{ url: string }>("download", password, { versionId: version.versionId })
        : await vaultAccess<{ url: string }>("download", undefined, {
            versionId: version.versionId,
            authToken: downloadAuthToken(),
          });
  check();
  const response = await fetch(result.url, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  const encrypted = await readBoundedResponse(response, MAX_VAULT_FILE_SIZE_BYTES + 16);
  check();
  const plain = await decryptBuffer(encrypted, vaultKey, version.iv, {
    userId: user.id,
    documentId: version.documentId,
    versionNumber: version.versionNumber,
  });
  const hash = await computeSHA256(plain);
  check();
  if (hash !== version.sha256Hash) throw new Error("Integridad comprometida. Descarga abortada.");
  return plain;
}
export function downloads(set: SetVault, get: GetVault, objectUrls: Set<string>): Pick<VaultActions, "downloadAndDecrypt"> {
  return {
    downloadAndDecrypt: async (version, suppliedKey) => {
      if (get().isLoading) return false;
      const generation = sensitiveGeneration();
      set({ isLoading: true, error: null });
      try {
        const plain = await readVerified(version, suppliedKey);
        if (generation !== sensitiveGeneration()) return false;
        const url = URL.createObjectURL(new Blob([plain], { type: version.mimeType }));
        objectUrls.add(url);
        const a = document.createElement("a");
        a.href = url;
        a.download = version.fileName;
        a.rel = "noopener";
        a.click();
        setTimeout(() => {
          URL.revokeObjectURL(url);
          objectUrls.delete(url);
        }, 1000);
        set({ isLoading: false });
        return true;
      } catch (error) {
        if (generation === sensitiveGeneration()) set({ isLoading: false, error: message(error) });
        return false;
      }
    },
  };
}
