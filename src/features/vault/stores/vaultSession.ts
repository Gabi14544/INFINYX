import { type FolderMetadata } from "../../../core/crypto/vaultCrypto";
import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import type { UploadStatus, VaultDocument, VaultVersionDescriptor } from "../../../shared/types";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { useDownloadAuthStore } from "./useDownloadAuthStore";
import { splitFolderAndFileName } from "../utils/folderUpload";
export function message(error: unknown): string {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}
export function activeVault() {
  const { user, session, vaultKey } = useAuthStore.getState();
  if (!user || !session || !vaultKey) throw new Error("La bóveda está bloqueada.");
  const generation = sensitiveGeneration();
  return {
    user,
    vaultKey,
    check: () => {
      const state = useAuthStore.getState();
      if (generation !== sensitiveGeneration() || state.user?.id !== user.id || state.vaultKey !== vaultKey)
        throw new Error("La sesión cambió o la bóveda fue bloqueada.");
    },
  };
}
export function downloadPassword(): string {
  const password = useDownloadAuthStore.getState().downloadSessionPassword;
  if (!password) throw new Error("Introduce tu contraseña de descarga/autorización.");
  return password;
}
export function toVersionDescriptor(doc: VaultDocument): VaultVersionDescriptor | null {
  const v = doc.latestVersion;
  return v
    ? {
        documentId: doc.id,
        versionId: v.id,
        versionNumber: v.version_number,
        storagePath: v.storage_path,
        iv: v.iv,
        sha256Hash: v.sha256_hash,
        fileName: doc.folder ? doc.name + ".zip" : splitFolderAndFileName(doc.name).baseName,
        mimeType: doc.mimeType ?? "application/octet-stream",
      }
    : null;
}
export interface BatchUploadProgress {
  current: number;
  total: number;
  currentFileName: string;
  uploaded: number;
  failed: number;
}
export interface VaultState {
  documents: VaultDocument[];
  isLoading: boolean;
  uploadStatus: UploadStatus;
  batchUploadProgress: BatchUploadProgress | null;
  error: string | null;
}
export interface VaultActions {
  fetchDocuments: () => Promise<void>;
  uploadDocument: (
    file: File,
    vaultKey: CryptoKey,
    logicalName?: string,
    folder?: FolderMetadata,
    signal?: AbortSignal,
    delivery?: string,
  ) => Promise<string | null>;
  uploadDocumentsBatch: (
    items: Array<{ file: File; logicalName?: string; folder?: FolderMetadata }>,
    vaultKey: CryptoKey,
    signal?: AbortSignal,
  ) => Promise<{ uploadedIds: string[]; failedFiles: string[] }>;
  deleteDocumentsBatch: (ids: string[], password?: string) => Promise<boolean>;
  downloadAndDecrypt: (version: VaultVersionDescriptor, vaultKey: CryptoKey) => Promise<boolean>;
  deleteDocument: (id: string) => Promise<boolean>;
  resetUploadStatus: () => void;
  clearError: () => void;
  reset: () => void;
}

type Vault = VaultState & VaultActions;
export type SetVault = import("zustand").StoreApi<Vault>["setState"];
export type GetVault = () => Vault;
