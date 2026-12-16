import { progress } from "./progress";
import { confirmUpload } from "../archive/conflicts";
import { useEffect, useRef, useState } from "react";
import type { DragEvent } from "react";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { useVaultStore } from "../stores/useVaultStore";
import { extractDroppedFiles } from "../utils/folderUpload";
import { groupUploadUnits, type UploadUnit } from "../archive/folderArchive";
import { packageUpload, type PackagedUpload } from "../archive/packageUpload";

export interface FileUploadModalProps {
  open: boolean;
  onClose: () => void;
}

export function useFileUploadModal({ open, onClose }: FileUploadModalProps) {
  const vaultKey = useAuthStore((s) => s.vaultKey);
  const uploadStatus = useVaultStore((s) => s.uploadStatus);
  const batchUploadProgress = useVaultStore((s) => s.batchUploadProgress);
  const vaultIsLoading = useVaultStore((s) => s.isLoading);
  const vaultError = useVaultStore((s) => s.error);
  const uploadDocument = useVaultStore((s) => s.uploadDocument);
  const uploadDocumentsBatch = useVaultStore((s) => s.uploadDocumentsBatch);
  const resetUploadStatus = useVaultStore((s) => s.resetUploadStatus);
  const clearError = useVaultStore((s) => s.clearError);

  const [files, setFiles] = useState<UploadUnit[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const selectionEpoch = useRef(0);
  const packaging = useRef<AbortController | null>(null);
  const [preparing, setPreparing] = useState<string | null>(null);

  // Al abrir el modal se restablece el estado para partir limpios
  useEffect(() => {
    const epoch = selectionEpoch;
    const preparation = packaging;
    const current = ++epoch.current;
    if (open) {
      queueMicrotask(() => {
        if (epoch.current !== current) return;
        setFiles([]);
        setLocalError(null);
        setDragging(false);
        setPreparing(null);
        resetUploadStatus();
        clearError();
      });
    }
    return () => {
      epoch.current++;
      preparation.current?.abort();
    };
  }, [open, resetUploadStatus, clearError]);

  if (!open) return null;

  const busy = preparing !== null || (vaultIsLoading && uploadStatus !== "done" && uploadStatus !== "error");
  const finished = uploadStatus === "done";
  const failed = uploadStatus === "error";
  const { isBatch, progressPct } = progress(uploadStatus, batchUploadProgress);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || busy) return;
    selectionEpoch.current++;
    clearError();
    const candidates = Array.from(fileList).map((f) => ({
      file: f,
      relativePath: f.webkitRelativePath && f.webkitRelativePath.length > 0 ? f.webkitRelativePath : undefined,
    }));
    try {
      setFiles(groupUploadUnits(candidates));
      setLocalError(null);
    } catch (error) {
      setLocalError(error instanceof Error ? error.message : "Selección inválida.");
      setFiles([]);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    clearError();
    const selection = ++selectionEpoch.current;
    try {
      const extracted = await extractDroppedFiles(e.dataTransfer);
      if (selection !== selectionEpoch.current) return;
      setFiles(groupUploadUnits(extracted));
      setLocalError(null);
    } catch (cause) {
      if (selection !== selectionEpoch.current) return;
      setLocalError(cause instanceof Error ? cause.message : "Error al procesar los archivos arrastrados.");
      setFiles([]);
    }
  };

  const handleUpload = async () => {
    if (!files.length || busy || !vaultKey) return;
    const selection = ++selectionEpoch.current;
    const controller = new AbortController();
    packaging.current = controller;
    setLocalError(null);
    try {
      const ready: PackagedUpload[] = [];
      // Validate/package every unit before starting any upload.
      for (const unit of files) {
        setPreparing(unit.kind === "folder" ? `Empaquetando ${unit.name}…` : "Preparando archivos…");
        ready.push(
          await confirmUpload(await packageUpload(unit, controller.signal), useVaultStore.getState().documents, controller.signal),
        );
      }
      if (selection !== selectionEpoch.current) return;
      setPreparing(null);
      if (ready.length === 1) {
        const item = ready[0]!;
        await uploadDocument(item.file, vaultKey, item.logicalName, item.folder, controller.signal);
      } else {
        const result = await uploadDocumentsBatch(ready, vaultKey, controller.signal);
        if (selection !== selectionEpoch.current) return;
        if (result.failedFiles.length) {
          const failed = new Set(result.failedFiles);
          setFiles((previous) => previous.filter((item) => failed.has(item.name)));
        }
      }
    } catch (error) {
      if (selection === selectionEpoch.current && !controller.signal.aborted)
        setLocalError(error instanceof Error ? error.message : "No se pudo preparar la carpeta.");
    } finally {
      if (packaging.current === controller) packaging.current = null;
      if (selection === selectionEpoch.current) setPreparing(null);
    }
  };

  const handleClose = () => {
    if (busy) return;
    selectionEpoch.current++;
    resetUploadStatus();
    clearError();
    setLocalError(null);
    setFiles([]);
    onClose();
  };

  const totalBytes = files.reduce((acc, f) => acc + f.size, 0);

  let statusLabel = "Cifrando archivo…";
  if (failed) {
    statusLabel = batchUploadProgress
      ? `${batchUploadProgress.uploaded} protegidos; ${batchUploadProgress.failed} fallidos`
      : "Error al procesar el archivo";
  } else if (finished) {
    statusLabel = isBatch
      ? `${batchUploadProgress?.total ?? files.length} archivos cifrados y protegidos`
      : "Archivo cifrado y protegido";
  } else if (isBatch && batchUploadProgress) {
    statusLabel = `Cifrando archivo ${batchUploadProgress.current} de ${batchUploadProgress.total}…`;
  }

  const cancel = () => packaging.current?.abort();
  return {
    vaultKey,
    uploadStatus,
    batchUploadProgress,
    vaultError,
    files,
    localError,
    preparing,
    finished,
    failed,
    progressPct,
    handleUpload,
    handleClose,
    totalBytes,
    statusLabel,
    busy,
    cancel,
    dragging,
    setDragging,
    fileInputRef,
    folderInputRef,
    handleFilesSelected,
    handleDrop,
  };
}
