import { create } from "zustand";
import { registerSensitiveCleanup } from "../../../shared/lib/sensitiveState";
import { type VaultActions, type VaultState } from "./vaultSession";
import { catalog } from "./catalog";
import { uploads } from "./uploads";
import { removal } from "./removal";
import { downloads } from "./downloads";
export { toVersionDescriptor, type BatchUploadProgress } from "./vaultSession";
const initial: VaultState = {
  documents: [],
  isLoading: false,
  uploadStatus: "idle",
  batchUploadProgress: null,
  error: null,
};
const objectUrls = new Set<string>();
export const useVaultStore = create<VaultState & VaultActions>()((set, get) => {
  return {
    ...initial,
    ...catalog(set),
    ...uploads(set, get),
    ...removal(set, get),
    ...downloads(set, get, objectUrls),
    resetUploadStatus: () => set({ uploadStatus: "idle", batchUploadProgress: null }),
    clearError: () => set({ error: null }),
    reset: () => set({ ...initial }),
  };
});
registerSensitiveCleanup(() => {
  useVaultStore.getState().reset();
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls.clear();
});
