import {
  computeSHA256,
  encryptBuffer,
  encryptMetadata,
  MAX_VAULT_FILE_SIZE_BYTES,
  type FolderMetadata,
} from "../../../core/crypto/vaultCrypto";
import { supabase } from "../../../shared/lib/supabase";
import { VAULT_BUCKET } from "../../../shared/types";
import type { VaultDocument } from "../../../shared/types";
import { resolveLogicalDocumentName } from "../utils/folderUpload";
import { activeVault, type GetVault, type SetVault } from "./vaultSession";
export function createUploader(set: SetVault, get: GetVault) {
  const uploadOne = async (
    file: File,
    suppliedKey: CryptoKey,
    logicalNameOverride?: string,
    folder?: FolderMetadata,
    signal?: AbortSignal,
    delivery?: string,
  ) => {
    const { user, vaultKey, check: valid } = activeVault();
    const check = () => {
      valid();
      signal?.throwIfAborted();
    };
    check();
    const logicalName = resolveLogicalDocumentName(file, logicalNameOverride);
    if (suppliedKey !== vaultKey) throw new Error("Clave de otra sesión.");
    if (!file.size || file.size > MAX_VAULT_FILE_SIZE_BYTES || logicalName.length > 1024)
      throw new Error("Archivo vacío, demasiado grande o nombre inválido.");
    // Name matching happens only in decrypted client memory, never in a server query.
    const existing = get().documents.find((d) => d.name === logicalName && Boolean(d.folder) === Boolean(folder));
    if (existing?.deleting)
      throw new Error("El documento tiene una eliminación pendiente. Reintenta el borrado antes de subir otra versión.");
    const documentId = existing?.id ?? crypto.randomUUID();
    const versionNumber = (existing?.latestVersion?.version_number ?? 0) + 1;
    if (versionNumber > 3) throw new Error("Se ha alcanzado el límite máximo de 3 versiones.");
    const context = { userId: user.id, documentId, versionNumber };
    const plain = await file.arrayBuffer();
    check();
    set({ uploadStatus: "hashing" });
    const sha256 = await computeSHA256(plain);
    check();
    set({ uploadStatus: "encrypting" });
    const metadata = await encryptMetadata(
      {
        name: logicalName,
        ...(folder ? { folder } : {}),
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        sha256,
      },
      vaultKey,
      context,
    );
    const { cipherBuffer, iv } = await encryptBuffer(plain, vaultKey, context);
    check();
    set({ uploadStatus: "uploading" });
    // Random immutable paths prevent concurrent requests from overwriting or deleting each other's upload.
    const storagePath = `${user.id}/${documentId}/${crypto.randomUUID()}.enc`;
    const { error: storageError } = await supabase.storage.from(VAULT_BUCKET).upload(storagePath, new Blob([cipherBuffer]), {
      contentType: "application/octet-stream",
      upsert: false,
      cacheControl: "0",
    });
    if (storageError) throw storageError;
    check();
    const args = {
      p_document_id: documentId,
      p_version_number: versionNumber,
      p_storage_path: storagePath,
      p_iv: iv,
      p_metadata: metadata,
    };
    const { data: versionId, error: commitError } = delivery
      ? await supabase.rpc("accept_delivery", { ...args, delivery })
      : await supabase.rpc("commit_vault_version", args);
    if (commitError) throw commitError;
    valid();
    if (typeof versionId !== "string")
      throw new Error("Respuesta de versión inválida. Actualiza el catálogo antes de reintentar.");
    const now = new Date().toISOString();
    const updated: VaultDocument = {
      ...(folder ? { folder } : {}),
      id: documentId,
      name: logicalName,
      mimeType: file.type || "application/octet-stream",
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      versionCount: versionNumber,
      latestVersion: {
        id: versionId,
        document_id: documentId,
        version_number: versionNumber,
        storage_path: storagePath,
        encrypted_metadata: metadata,
        iv,
        created_at: now,
        sha256_hash: sha256,
        file_size: file.size,
      },
    };
    set((state) => ({
      documents: [updated, ...state.documents.filter((d) => d.id !== documentId)],
    }));
    return documentId;
  };
  return uploadOne;
}
