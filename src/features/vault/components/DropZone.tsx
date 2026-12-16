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
      className={`flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
        dragging
          ? "border-sky-500 bg-sky-50 dark:border-[#38BDF8] dark:bg-[#38BDF8]/10"
          : files.length > 0
            ? "border-sky-400/60 bg-slate-50 dark:border-[#38BDF8]/60 dark:bg-[#07090E]"
            : "border-slate-200 bg-slate-50 hover:border-sky-400 hover:bg-slate-100/60 dark:border-[#1E293B] dark:bg-[#07090E] dark:hover:border-[#38BDF8]/50 dark:hover:bg-[#07090E]/80"
      } ${busy ? "pointer-events-none opacity-70" : ""}`}
    >
      {/* Inputs nativos ocultos */}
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

      <Upload className="h-8 w-8 text-[#0284C7] dark:text-[#38BDF8]" />

      {files.length === 1 && files[0] ? (
        <>
          <p className="max-w-full truncate text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
            {files[0].kind === "folder" ? "Carpeta: " : ""}
            {files[0].name}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            {formatSize(files[0].size)} ·{" "}
            {files[0].kind === "folder" ? `${files[0].entries.length} archivos · Se descargará como ZIP` : "Listo para cifrar"}
          </p>
        </>
      ) : files.length > 1 ? (
        <>
          <p className="max-w-full truncate text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
            {files.length} elementos listos para cifrar (Tamaño total: {formatSize(totalBytes)})
          </p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">Máx. 50 MiB por archivo o carpeta</p>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-slate-900 dark:text-[#F8FAFC]">Arrastra archivos o una carpeta completa aquí</p>
          <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
            El texto plano nunca abandona este dispositivo sin cifrar · Máx. 50 MiB por archivo o carpeta
          </p>
        </>
      )}

      {/* Botones de selección explícita */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            fileInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-[#38BDF8]/50 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#BAE6FD] dark:hover:bg-[#1E293B]"
        >
          <FileUp className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
          Seleccionar archivos
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            folderInputRef.current?.click();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-[#38BDF8]/50 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#BAE6FD] dark:hover:bg-[#1E293B]"
        >
          <FolderUp className="h-3.5 w-3.5 text-[#0284C7] dark:text-[#38BDF8]" />
          Seleccionar carpeta
        </button>
      </div>
    </div>
  );
}
