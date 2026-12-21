import { decryptMetadata } from "../../../core/crypto/vaultCrypto";
import { supabase } from "../../../shared/lib/supabase";
import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import type { DocumentRow, DocumentVersionRow, VaultDocument } from "../../../shared/types";
import { activeVault, message, type VaultActions, type SetVault } from "./vaultSession";

export function catalog(set: SetVault): Pick<VaultActions, "fetchDocuments"> {
  return {
    fetchDocuments: async () => {
      const generation = sensitiveGeneration();
      set({ isLoading: true, error: null });
      try {
        const { user, vaultKey, check } = activeVault();
        // Fetch every document, including vaults larger than PostgREST's default 1000-row cap.
        const rows: DocumentRow[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase
            .from("documents")
            .select("id,user_id,deleting,created_at,updated_at")
            .eq("user_id", user.id)
            .order("updated_at", { ascending: false })
            .order("id", { ascending: false })
            .range(offset, offset + 499);
          if (error) throw error;
          check();
          rows.push(...(data ?? []));
          if (!data || data.length < 500) break;
        }
        const versions: DocumentVersionRow[] = [];
        // Three immutable versions per document: 100 IDs stay below URL and row limits.
        for (let offset = 0; offset < rows.length; offset += 100) {
          const { data, error } = await supabase
            .from("document_versions")
            .select("*")
            .in(
              "document_id",
              rows.slice(offset, offset + 100).map((row) => row.id),
            )
            .order("version_number");
          if (error) throw error;
          check();
          versions.push(...(data ?? []));
        }
        const byDocument = new Map<string, DocumentVersionRow[]>();
        for (const version of versions) {
          const history = byDocument.get(version.document_id) ?? [];
          history.push(version);
          byDocument.set(version.document_id, history);
        }
        const documents: VaultDocument[] = [];
        for (const row of rows) {
          const history = byDocument.get(row.id) ?? [];
          const latest = history.at(-1);
          if (!latest) continue;
          const metadata = await decryptMetadata(latest.encrypted_metadata, vaultKey, {
            userId: user.id,
            documentId: row.id,
            versionNumber: latest.version_number,
          });
          check();
          documents.push({
            id: row.id,
            name: metadata.name,
            ...(metadata.folder ? { folder: metadata.folder } : {}),
            mimeType: metadata.mimeType,
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            deleting: Boolean(row.deleting),
            versionCount: history.length,
            history,
            latestVersion: {
              ...latest,
              sha256_hash: metadata.sha256,
              file_size: metadata.size,
            },
          });
        }
        check();
        set({ documents, isLoading: false });
      } catch (error) {
        if (generation === sensitiveGeneration()) set({ isLoading: false, error: message(error) });
      }
    },
  };
}
