import { useState, type ReactNode } from "react";
import { Download, Eye, Folder, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import type { VaultDocument } from "../../../shared/types";
import DeleteDocumentModal from "./DeleteDocumentModal";
import DocumentPreviewModal from "./DocumentPreviewModal";
import { formatDate, formatSize } from "../utils/formatters";
import { splitFolderAndFileName } from "../utils/folderUpload";

interface DocumentCardProps {
  tools: ReactNode;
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

function extKind(doc: VaultDocument): [string, string] {
  if (doc.folder) return ["zip", "ZIP"];
  const mime = (doc.mimeType ?? "").toLowerCase();
  const ext = doc.name.includes(".") ? doc.name.split(".").pop()!.slice(0, 4).toUpperCase() : "DOC";
  if (mime.includes("pdf") || ext === "PDF") return ["pdf", "PDF"];
  if (mime.startsWith("image/") || ["JPG", "JPEG", "PNG", "WEBP", "SVG"].includes(ext)) return ["img", ext];
  if (mime.includes("sheet") || mime.includes("csv") || ["XLSX", "XLS", "CSV"].includes(ext)) return ["sheet", ext];
  if (mime.includes("zip") || ext === "ZIP") return ["zip", "ZIP"];
  return ["txt", ext];
}

export default function DocumentCard({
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
}: DocumentCardProps) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const version = doc.latestVersion;
  const isDownloading = downloading === doc.id;
  const isDeleting = Boolean(doc.deleting);
  const isBusy = busy || isDownloading;
  const { folderPath, baseName } = splitFolderAndFileName(doc.name);
  const [kind, label] = extKind(doc);

  return (
    <>
      <article className="doc-card" data-doc-item data-ext={kind} data-deleting={isDeleting || undefined}>
        <div className="doc-card-thumb">
          <div className="doc-card-check">
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect(doc.id)}
              disabled={isBusy}
              aria-label={`Seleccionar documento ${doc.name}`}
              className="h-4 w-4 cursor-pointer rounded accent-[var(--primary)]"
            />
          </div>
          <div className="doc-card-sheet" aria-hidden="true">
            <div className="doc-card-lines">
              <i />
              <i />
              <i />
            </div>
            <span className="doc-card-ext">{label}</span>
          </div>
          <span className="doc-card-version">v{version?.version_number ?? "—"}</span>
        </div>

        <div className="doc-card-body">
          {doc.folder && (
            <span className="doc-card-folder">
              <Folder size={12} />
              <span>Carpeta cifrada · {doc.folder.fileCount} archivos · ZIP</span>
            </span>
          )}
          {folderPath && !doc.folder && <span className="doc-card-folder" title={`Carpeta: ${folderPath}`}><Folder size={12} /><span>{folderPath}</span></span>}
          <h3 className="doc-card-title" title={doc.name}>{baseName}</h3>
          <div className="doc-card-meta">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck size={12} className="text-[var(--primary)]" aria-hidden="true" />
              {version ? formatSize(version.file_size) : "—"}
            </span>
            <span>{version ? formatDate(version.created_at) : formatDate(doc.createdAt)}</span>
          </div>
          {isDeleting && (
            <span role="status" className="mt-1 inline-flex w-fit rounded border border-[var(--amber-edge)] bg-[var(--amber-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--gold)]">
              Eliminación pendiente
            </span>
          )}
        </div>

        <div className="doc-card-actions">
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
                <Loader2 size={15} className="animate-spin text-[var(--primary)]" />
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
      </article>
      <DocumentPreviewModal doc={doc} open={previewOpen} onClose={() => setPreviewOpen(false)} />
      <DeleteDocumentModal doc={doc} open={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </>
  );
}
