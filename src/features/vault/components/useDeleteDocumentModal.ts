import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { vaultAccess } from "../../../shared/lib/vaultAccess";
import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import type { VaultDocument } from "../../../shared/types";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../stores/useDownloadAuthStore";
import { useVaultStore } from "../stores/useVaultStore";

export interface DeleteDocumentModalProps {
  doc: VaultDocument | null;
  open: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function useDeleteDocumentModal({ doc, open, onClose, onDeleted }: DeleteDocumentModalProps) {
  const user = useAuthStore((s) => s.user);
  const downloadAuthToken = useDownloadAuthStore((s) => s.downloadAuthToken);
  const getValidToken = useDownloadAuthStore((s) => s.getValidToken);
  const setDownloadAuthToken = useDownloadAuthStore((s) => s.setDownloadAuthToken);
  const deleteDocument = useVaultStore((s) => s.deleteDocument);

  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reiniciar estado cada vez que se abre el modal
  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setPassword("");
      setShowPassword(false);
      setBusy(false);
      setError(null);
    });
  }, [open]);

  // Cierre con la tecla Escape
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

  if (!open || !doc) return null;

  const handleDelete = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);

    const activeUser = user ?? useAuthStore.getState().user ?? useAuthStore.getState().session?.user ?? null;
    if (!activeUser) {
      setError("No hay un usuario autenticado en la sesión actual.");
      return;
    }

    setBusy(true);

    try {
      // Paso 2: Validación de Seguridad si la contraseña no está en RAM
      if (getValidToken() === null) {
        if (password.length === 0) {
          setError("Introduce tu contraseña de descarga/autorización.");
          setBusy(false);
          return;
        }

        const generation = sensitiveGeneration();
        const verified = await vaultAccess<{ ok: true; authToken?: string; expiresAt?: string }>("verify", password);
        if (generation !== sensitiveGeneration()) return;
        if (typeof verified.authToken !== "string" || !verified.authToken) {
          throw new Error("Respuesta de autorización inválida.");
        }

        setDownloadAuthToken(verified.authToken, verified.expiresAt);
      }

      // Ejecutar la eliminación del documento y sus versiones
      const success = await deleteDocument(doc.id);
      if (success) {
        onDeleted?.();
        onClose();
      } else {
        const currentStoreError = useVaultStore.getState().error;
        setError(currentStoreError ?? "No se pudo eliminar el documento de la bóveda.");
      }
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message.length > 0 ? cause.message : "Ocurrió un error inesperado al procesar la eliminación.",
      );
    } finally {
      setBusy(false);
    }
  };

  const hasAuthorizedSession = Boolean(downloadAuthToken && getValidToken());

  return { doc, onClose, hasAuthorizedSession, handleDelete, password, setPassword, showPassword, setShowPassword, busy, error };
}
