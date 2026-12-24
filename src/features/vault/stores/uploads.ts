import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import { validateAndPrepareFiles } from "../utils/folderUpload";
import { activeVault, message, type VaultActions, type GetVault, type SetVault } from "./vaultSession";
import { createUploader } from "./commitUpload";
export function uploads(set: SetVault, get: GetVault): Pick<VaultActions, "uploadDocument" | "uploadDocumentsBatch"> {
  const uploadOne = createUploader(set, get);
  return {
    uploadDocument: async (file, key, logicalName, folder, signal, delivery) => {
      if (get().isLoading) return null;
      const generation = sensitiveGeneration();
      set({
        isLoading: true,
        error: null,
        uploadStatus: "reading",
        batchUploadProgress: null,
      });
      try {
        const id = await uploadOne(file, key, logicalName, folder, signal, delivery);
        await get().fetchDocuments();
        if (generation === sensitiveGeneration()) set({ isLoading: false, uploadStatus: "done" });
        return id;
      } catch (error) {
        if (generation === sensitiveGeneration())
          set({
            isLoading: false,
            uploadStatus: "error",
            error: message(error),
          });
        return null;
      }
    },
    uploadDocumentsBatch: async (items, key, signal) => {
      const uploadedIds: string[] = [];
      const failedFiles: string[] = [];
      if (get().isLoading)
        return {
          uploadedIds,
          failedFiles: items.map((i) => i.logicalName ?? i.file.name),
        };
      if (!items.length) return { uploadedIds, failedFiles };
      const generation = sensitiveGeneration();
      const prepared = validateAndPrepareFiles(items.map((i) => ({ file: i.file, relativePath: i.logicalName })));
      if (prepared.error) {
        set({
          uploadStatus: "error",
          error: prepared.error,
          batchUploadProgress: null,
        });
        return {
          uploadedIds,
          failedFiles: items.map((i) => i.logicalName ?? i.file.name),
        };
      }
      set({ isLoading: true, error: null, uploadStatus: "reading" });
      try {
        const vault = activeVault();
        for (let index = 0; index < prepared.validFiles.length; index++) {
          vault.check();
          const item = prepared.validFiles[index]!;
          set({
            batchUploadProgress: {
              current: index + 1,
              total: prepared.validFiles.length,
              currentFileName: item.logicalName,
              uploaded: uploadedIds.length,
              failed: failedFiles.length,
            },
          });
          try {
            uploadedIds.push(
              await uploadOne(
                item.file,
                key,
                item.logicalName,
                items.find((input) => input.file === item.file && (input.logicalName ?? input.file.name) === item.logicalName)?.folder,
                signal,
              ),
            );
          } catch (error) {
            vault.check();
            failedFiles.push(item.logicalName);
            // Do not log filenames or plaintext metadata outside the local UI.
            set({ error: message(error) });
          }
        }
        vault.check();
        set((state) => ({
          batchUploadProgress: state.batchUploadProgress && {
            ...state.batchUploadProgress,
            uploaded: uploadedIds.length,
            failed: failedFiles.length,
          },
        }));
        await get().fetchDocuments();
        vault.check();
        const refreshError = get().error;
        set({
          isLoading: false,
          uploadStatus: failedFiles.length ? "error" : "done",
          error: failedFiles.length
            ? `Se protegieron ${uploadedIds.length} archivos y fallaron ${failedFiles.length}. Puedes reintentar los fallidos.`
            : refreshError,
        });
      } catch (error) {
        if (generation === sensitiveGeneration())
          set({
            isLoading: false,
            uploadStatus: "error",
            error: message(error),
          });
        for (const item of prepared.validFiles.slice(uploadedIds.length + failedFiles.length)) failedFiles.push(item.logicalName);
      }
      return { uploadedIds, failedFiles };
    },
  };
}
