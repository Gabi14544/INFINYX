import { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { toVersionDescriptor, useVaultStore } from "../stores/useVaultStore";
import { useDownloadAuthStore } from "../stores/useDownloadAuthStore";
import type { VaultDocument } from "../../../shared/types";
import { vaultAccess } from "../../../shared/lib/vaultAccess";

export function useTransfers() {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<"loading" | "missing" | "configured" | "error">("loading");
  const [statusRefresh, setStatusRefresh] = useState(0);
  const [passwordStatusError, setPasswordStatusError] = useState<string | null>(null);
  const [setupNotice, setSetupNotice] = useState<string | null>(null);
  const [pendingDoc, setPendingDoc] = useState<VaultDocument | null>(null);

  // Estados de selección múltiple y borrado masivo
  const [selectedIdsState, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteMode, setBulkDeleteMode] = useState<"selected" | "all" | null>(null);

  const vaultKey = useAuthStore((s) => s.vaultKey);
  const signOut = useAuthStore((s) => s.signOut);

  const documents = useVaultStore((s) => s.documents);
  const isLoading = useVaultStore((s) => s.isLoading);
  const error = useVaultStore((s) => s.error);
  const fetchDocuments = useVaultStore((s) => s.fetchDocuments);
  const downloadAndDecrypt = useVaultStore((s) => s.downloadAndDecrypt);
  const clearError = useVaultStore((s) => s.clearError);

  const downloadSessionPassword = useDownloadAuthStore((s) => s.downloadSessionPassword);

  useEffect(() => {
    if (vaultKey) {
      void fetchDocuments();
    }
    // Carga inicial al desbloquear; no se repite en cada render.
  }, [vaultKey, fetchDocuments]);

  useEffect(() => {
    let cancelled = false;
    void vaultAccess<{ configured: boolean }>("status")
      .then(({ configured }) => {
        if (!cancelled) {
          setPasswordStatusError(null);
          setPasswordStatus(configured ? "configured" : "missing");
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setPasswordStatus("error");
          setPasswordStatusError(cause instanceof Error ? cause.message : "No se pudo consultar el servicio de autorización.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [vaultKey, statusRefresh]);
  const requestSetup = () => {
    setSetupNotice("Primero usa el botón “Crear contraseña de descarga y eliminación”.");
    document.getElementById("setup-password-button")?.focus();
  };

  const selectedIds = useMemo(() => {
    const visible = new Set(documents.map((doc) => doc.id));
    return selectedIdsState.filter((id) => visible.has(id));
  }, [documents, selectedIdsState]);

  /** Ejecuta el pipeline inverso (descargar -> descifrar -> validar -> entregar). */
  const runDownload = async (doc: VaultDocument) => {
    const descriptor = toVersionDescriptor(doc);
    if (!descriptor || !vaultKey || downloadingId) return;
    setDownloadingId(doc.id);
    clearError();
    try {
      await downloadAndDecrypt(descriptor, vaultKey);
    } finally {
      setDownloadingId(null);
    }
  };

  /**
   * Pulsación de "Descargar archivo":
   * - Con contraseña en RAM -> descarga directa.
   * - Sin ella -> se encola el documento y se abre el modal de seguridad.
   */
  const handleDownload = (doc: VaultDocument) => {
    if (downloadingId || passwordStatus === "loading" || passwordStatus === "error") return;
    if (passwordStatus !== "configured") {
      requestSetup();
      return;
    }
    if (downloadSessionPassword !== null) {
      void runDownload(doc);
      return;
    }
    setPendingDoc(doc);
    setAuthModalOpen(true);
  };

  /** Tras validarse en el modal, descarga el archivo que quedó encolado. */
  const handleAuthenticated = () => {
    setAuthModalOpen(false);
    const target = pendingDoc;
    setPendingDoc(null);
    if (target) {
      void runDownload(target);
    }
  };

  const handleAuthModalClose = () => {
    setAuthModalOpen(false);
    setPendingDoc(null);
  };

  const handleSignOut = async () => {
    await signOut();
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const docsForBulkDelete = bulkDeleteMode === "all" ? documents : documents.filter((d) => selectedIds.includes(d.id));

  return {
    uploadOpen,
    setUploadOpen,
    downloadingId,
    authModalOpen,
    setupOpen,
    setSetupOpen,
    passwordStatus,
    setPasswordStatus,
    setStatusRefresh,
    passwordStatusError,
    setupNotice,
    setSetupNotice,
    selectedIds,
    setSelectedIds,
    bulkDeleteMode,
    setBulkDeleteMode,
    documents,
    isLoading,
    error,
    requestSetup,
    handleDownload,
    handleAuthenticated,
    handleAuthModalClose,
    handleSignOut,
    handleToggleSelect,
    docsForBulkDelete,
  };
}
