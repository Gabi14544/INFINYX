import { useEffect, useState } from "react";
import { Copy, FileArchive, FileImage, FileText, LockKeyhole, X } from "lucide-react";
import type { VaultDocument } from "../../../shared/types";
import Modal from "../../../shared/components/Modal";
import { formatDateTime, formatSize } from "../utils/formatters";
import VersionViewer from "./VersionViewer";

interface Props {
  doc: VaultDocument | null;
  open: boolean;
  onClose: () => void;
}
function Metadata({ doc }: { doc: VaultDocument }) {
  const [copy, label] = useState("Copiar huella");
  useEffect(() => {
    if (copy === "Copiar huella") return;
    const timer = setTimeout(() => label("Copiar huella"), 2000);
    return () => clearTimeout(timer);
  }, [copy]);
  const v = doc.latestVersion;
  if (!v) return <p>Sin versión disponible.</p>;
  const Icon =
    doc.folder || doc.mimeType === "application/zip" ? FileArchive : doc.mimeType?.startsWith("image/") ? FileImage : FileText;
  const hash = v.sha256_hash;
  async function copyHash() {
    try {
      await navigator.clipboard.writeText(hash);
      label("Copiada");
    } catch {
      label("Copia manualmente");
    }
  }
  return (
    <>
      <header>
        <span className="stamp aqua">
          <Icon />
        </span>
        <div>
          <small>VISTA PREVIA</small>
          <h2>{doc.name}</h2>
        </div>
      </header>
      <dl>
        <div>
          <dt>Versión actual</dt>
          <dd>v{v.version_number}</dd>
        </div>
        <div>
          <dt>Tamaño</dt>
          <dd>{formatSize(v.file_size)}</dd>
        </div>
        <div>
          <dt>Tipo MIME</dt>
          <dd>{doc.mimeType || "Sin especificar"}</dd>
        </div>
        <div>
          <dt>Actualización</dt>
          <dd>{formatDateTime(v.created_at)}</dd>
        </div>
      </dl>
      {doc.folder && (
        <p>
          ZIP · {doc.folder.fileCount} archivos · {formatSize(doc.folder.originalSize)} originales
        </p>
      )}
      <div className="fingerprint">
        <div>
          <LockKeyhole size={15} />
          Huella SHA-256
          <button onClick={() => void copyHash()}>
            <Copy size={14} />
            {copy}
          </button>
        </div>
        <code>{v.sha256_hash}</code>
      </div>
    </>
  );
}
export default function DocumentPreviewModal({ doc, open, onClose }: Props) {
  if (!open || !doc) return null;
  return (
    <Modal className="preview" title={"Vista previa de " + doc.name} close={onClose}>
      <button className="close-preview" aria-label="Cerrar modal" onClick={onClose}>
        <X size={18} />
      </button>
      <Metadata doc={doc} />
      <VersionViewer doc={doc} close={onClose} />
    </Modal>
  );
}
