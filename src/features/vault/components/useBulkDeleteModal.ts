import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { VaultDocument } from "../../../shared/types";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../stores/useDownloadAuthStore";
import { useVaultStore } from "../stores/useVaultStore";

export interface BulkDeleteModalProps {
  open: boolean;
  docsToDelete: VaultDocument[];
  isDeleteAll: boolean;
  isEmptyTrash?: boolean;
  onClose: () => void;
  onDeleted: () => void;
}

export function useBulkDeleteModal({ open, docsToDelete, isDeleteAll, isEmptyTrash = false, onClose, onDeleted }: BulkDeleteModalProps) {
  const user = useAuthStore((s) => s.user);
  const activeToken = useDownloadAuthStore((s) => s.downloadAuthToken);
  const getValidToken = useDownloadAuthStore((s) => s.getValidToken);
  const hasAuthorizedSession = Boolean(activeToken && getValidToken());
  const deleteDocumentsBatch = useVaultStore((s) => s.deleteDocumentsBatch);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setPassword("");
      setShowPassword(false);
      setBusy(false);
      setError(null);
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, busy, onClose]);

  if (!open || docsToDelete.length === 0) return null;

  const count = docsToDelete.length;
  const previewDocs = docsToDelete.slice(0, 4);
  const remainingCount = count - previewDocs.length;

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const activeUser = user ?? useAuthStore.getState().user ?? useAuthStore.getState().session?.user ?? null;
    if (!activeUser) {
      setError("No hay un usuario autenticado en la sesión actual.");
      return;
    }

    if (!hasAuthorizedSession && password.length === 0) {
      setError("Debes escribir tu contraseña de descarga para autorizar la eliminación.");
      return;
    }

    setBusy(true);

    try {
      const docIds = docsToDelete.map((doc) => doc.id);
      const success = await deleteDocumentsBatch(docIds, hasAuthorizedSession ? undefined : password);
      setPassword("");

      if (success) {
        onDeleted();
        onClose();
      } else {
        const storeError = useVaultStore.getState().error;
        setError(storeError ?? "No se pudieron eliminar los documentos seleccionados.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message.length > 0 ? cause.message : "Ocurrió un error inesperado al procesar la eliminación.",
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    isDeleteAll,
    isEmptyTrash,
    onClose,
    hasAuthorizedSession,
    count,
    previewDocs,
    remainingCount,
    handleDelete,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    busy,
    error,
  };
}
