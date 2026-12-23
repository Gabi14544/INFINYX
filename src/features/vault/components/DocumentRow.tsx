import { useState } from "react";
import { Download, Eye, FileText, Folder, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import type { VaultDocument } from "../../../shared/types";
import DeleteDocumentModal from "./DeleteDocumentModal";
import DocumentPreviewModal from "./DocumentPreviewModal";
import { formatDate, formatSize, shortHash } from "../utils/formatters";
import { splitFolderAndFileName } from "../utils/folderUpload";

interface DocumentRowProps {
  tools: React.ReactNode;
  doc: VaultDocument;
  downloading: string | null;
  selected: boolean;
  busy: boolean;
  authorizationUnavailable?: boolean;
  onToggleSelect: (id: string) => void;
  onDownload: (doc: VaultDocument) => void;
  onRequestSetup?: () => void;
  passwordConfigured?: boolean;
}

export default function DocumentRow({
  tools,
  doc,
  downloading,
  selected,
  busy,
  authorizationUnavailable = false,
  onToggleSelect,
  onDownload,
  onRequestSetup,
  passwordConfigured,
}: DocumentRowProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const version = doc.latestVersion;
  const isDownloading = downloading === doc.id;
  const isDeleting = Boolean(doc.deleting);
  const isBusy = busy || isDownloading;

  const { folderPath, baseName } = splitFolderAndFileName(doc.name);

  return (
    <>
      <tr className="doc-row" data-doc-item>
        <td className="doc-check-cell">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggleSelect(doc.id)}
            disabled={isBusy}
            aria-label={`Seleccionar documento ${doc.name}`}
            className="h-4 w-4 cursor-pointer rounded accent-[var(--primary)]"
          />
        </td>

        <td className="doc-name-cell">
          <div className="doc-name-wrap">
            <span className="doc-file-icon" aria-hidden="true">
              {doc.folder ? <Folder size={15} /> : <FileText size={15} />}
            </span>
            <div className="doc-title-col">
              {doc.folder && (
                <span className="text-[11px] text-[var(--soft)]">Carpeta cifrada · {doc.folder.fileCount} archivos · ZIP</span>
              )}
              {folderPath && !doc.folder && (
                <span title={`Carpeta: ${folderPath}`} className="inline-flex w-fit items-center gap-1 text-[11px] text-[var(--aqua)]">
                  <Folder size={11} className="shrink-0" />
                  <span className="max-w-[180px] truncate">{folderPath}</span>
                </span>
              )}
              <div className="doc-title-row">
                <span className="doc-title" title={doc.name}>
                  {baseName}
                </span>
                <span title="Cifrado AES-GCM-256 verificado" className="inline-flex shrink-0 text-[var(--aqua)]">
                  <ShieldCheck size={14} />
                </span>
                {isDeleting && (
                  <span
                    role="status"
                    className="inline-flex shrink-0 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
                  >
                    Eliminación pendiente
                  </span>
                )}
              </div>
            </div>
          </div>
        </td>

        <td className="whitespace-nowrap">
          <span className="doc-version-pill">v{version?.version_number ?? "—"}</span>
        </td>

        <td className="whitespace-nowrap">
          {version ? (
            <span className="doc-hash" title={version.sha256_hash}>
              {shortHash(version.sha256_hash)}
            </span>
          ) : (
            <span className="doc-meta">sin versión</span>
          )}
        </td>

        <td className="doc-meta">{version ? formatSize(version.file_size) : "—"}</td>

        <td className="doc-meta">{version ? formatDate(version.created_at) : formatDate(doc.createdAt)}</td>

        <td className="doc-actions-cell">
          <div className="doc-actions">
            {!isDeleting && tools}
            <button
              type="button"
              onClick={() => onDownload(doc)}
              disabled={!version || isBusy || isDeleting || authorizationUnavailable}
              title={isDeleting ? "Eliminación pendiente" : "Descargar archivo"}
              aria-label={`Descargar archivo ${doc.name}`}
              className="icon-action"
            >
              {isDownloading ? (
                <>
                  <Loader2 size={15} className="animate-spin text-[var(--aqua)]" />
                  <span className="sr-only">Descifrando…</span>
                </>
              ) : (
                <>
                  <Download size={15} />
                  <span className="sr-only">Descargar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              disabled={isDeleting}
              aria-label={`Visualizar ${doc.name}`}
              title={isDeleting ? "Eliminación pendiente" : "Visualizar"}
              className="icon-action"
            >
              <Eye size={15} />
              <span className="sr-only">Visualizar</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (passwordConfigured === false) onRequestSetup?.();
                else setDeleteOpen(true);
              }}
              disabled={isBusy || authorizationUnavailable}
              aria-label={`${isDeleting ? "Reintentar borrado de" : "Eliminar"} ${doc.name}`}
              title={isDeleting ? "Reintentar eliminación pendiente" : "Eliminar documento"}
              className="icon-action is-danger"
            >
              <Trash2 size={15} />
              <span className="sr-only">{isDeleting ? "Reintentar borrado" : "Eliminar"}</span>
            </button>
          </div>
        </td>
      </tr>

      <DocumentPreviewModal doc={doc} open={previewOpen} onClose={() => setPreviewOpen(false)} />
      <DeleteDocumentModal doc={doc} open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </>
  );
}
