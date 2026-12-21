import { vaultAccess } from "../../../shared/lib/vaultAccess";
import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import { activeVault, downloadAuthToken, message, type VaultActions, type GetVault, type SetVault } from "./vaultSession";

export function removal(set: SetVault, get: GetVault): Pick<VaultActions, "deleteDocument" | "deleteDocumentsBatch"> {
  return {
    deleteDocumentsBatch: async (ids, suppliedPassword) => {
      if (get().isLoading) return false;
      const uniqueIds = [...new Set(ids)];
      if (!uniqueIds.length) return true;
      const generation = sensitiveGeneration();
      let deleted = 0;
      set({ isLoading: true, error: null });
      try {
        const { check } = activeVault();
        const authToken = suppliedPassword ? undefined : downloadAuthToken();
        for (let offset = 0; offset < uniqueIds.length; offset += 50) {
          check();
          const chunk = uniqueIds.slice(offset, offset + 50);
          const result = await vaultAccess<{ ok: true; deletedIds: string[]; failedIds: string[] }>(
            "delete-batch",
            suppliedPassword,
            authToken ? { documentIds: chunk, authToken } : { documentIds: chunk },
          );
          check();
          const expected = new Set(chunk);
          const returned = [...result.deletedIds, ...result.failedIds];
          if (returned.length !== chunk.length || new Set(returned).size !== returned.length || returned.some((id) => !expected.has(id)))
            throw new Error("Resultado de borrado inválido. Actualiza el catálogo.");
          const removed = new Set(result.deletedIds);
          deleted += removed.size;
          set((state) => ({
            documents: state.documents.filter((doc) => !removed.has(doc.id)),
          }));
          if (result.failedIds.length)
            throw new Error(
              `Se eliminaron ${deleted} documentos; ${uniqueIds.length - deleted} siguen pendientes. Reintenta los restantes.`,
            );
        }
        set({ isLoading: false });
        return true;
      } catch (error) {
        if (generation === sensitiveGeneration())
          set({
            isLoading: false,
            error: `${message(error)}${deleted ? ` Se eliminaron ${deleted} documentos antes del fallo.` : ""}`,
          });
        return false;
      }
    },
    deleteDocument: async (id) => {
      if (get().isLoading) return false;
      const generation = sensitiveGeneration();
      set({ isLoading: true, error: null });
      try {
        const { check } = activeVault();
        await vaultAccess("delete", undefined, { documentId: id, authToken: downloadAuthToken() });
        check();
        set((state) => ({
          documents: state.documents.filter((d) => d.id !== id),
          isLoading: false,
        }));
        return true;
      } catch (error) {
        if (generation === sensitiveGeneration()) set({ isLoading: false, error: message(error) });
        return false;
      }
    },
  };
}
