import { FileUp, FolderUp, Upload } from "lucide-react";
import { formatSize } from "../utils/formatters";
import type { useFileUploadModal } from "./useFileUploadModal";

export default function DropZone({
  files,
  totalBytes,
  dragging,
  setDragging,
  fileInputRef,
  folderInputRef,
  busy,
  handleFilesSelected,
  handleDrop,
}: NonNullable<ReturnType<typeof useFileUploadModal>>) {
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!busy) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`flex flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed px-6 py-8 text-center transition ${
        dragging
          ? "border-[var(--primary)] bg-[var(--tint)]"
          : files.length > 0
            ? "border-[var(--primary)] bg-[var(--bg)]"
            : "border-[var(--edge)] bg-[var(--bg)] hover:border-[var(--primary)] hover:bg-[var(--tint)]/40"
      } ${busy ? "pointer-events-none opacity-70" : ""}`}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
        disabled={busy}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
        className="hidden"
        onChange={(e) => {
          handleFilesSelected(e.target.files);
          e.target.value = "";
        }}
        disabled={busy}
      />

      <Upload className="h-8 w-8 text-[var(--primary)]" />

      {files.length === 1 && files[0] ? (
        <>
          <p className="max-w-full truncate text-sm font-semibold text-[var(--text)]">
            {files[0].kind === "folder" ? "Carpeta: " : ""}
            {files[0].name}
          </p>
          <p className="text-xs text-[var(--soft)]">
            {formatSize(files[0].size)} ·{" "}
            {files[0].kind === "folder" ? `${files[0].entries.length} archivos · Se descargará como ZIP` : "Listo para cifrar"}
          </p>
        </>
      ) : files.length > 1 ? (
        <>
          <p className="max-w-full truncate text-sm font-semibold text-[var(--text)]">
            {files.length} elementos listos para cifrar (Tamaño total: {formatSize(totalBytes)})
          </p>
          <p className="text-xs text-[var(--soft)]">Máx. 50 MiB por archivo o carpeta</p>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-[var(--text)]">Arrastra archivos o una carpeta completa aquí</p>
          <p className="text-xs text-[var(--soft)]">
            El texto plano nunca abandona este dispositivo sin cifrar · Máx. 50 MiB por archivo o carpeta
          </p>
        </>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--edge)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--primary)] hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FileUp className="h-3.5 w-3.5 text-[var(--primary)]" />
          Seleccionar archivos
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            folderInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--edge)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--primary)] hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <FolderUp className="h-3.5 w-3.5 text-[var(--primary)]" />
          Seleccionar carpeta
        </button>
      </div>
    </div>
  );
}
