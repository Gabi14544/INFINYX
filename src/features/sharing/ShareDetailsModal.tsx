import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { Version } from "../comparison/model";
import { formatDateTime, formatSize } from "../vault/utils/formatters";
import type { Link } from "./owner";
import { SHARE_STATES } from "./ShareRow";

type Props = { link: Link | null; rows: Version[]; close: () => void };

export default function ShareDetailsModal({ link, rows, close }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (link && !dialog.open) dialog.showModal();
    if (!link && dialog.open) dialog.close();
  }, [link]);

  return (
    <dialog
      ref={ref}
      className="panel share-modal"
      aria-labelledby="share-details-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      {link && (
        <div className="flow">
          <div className="share-modal-head">
            <div>
              <h2 id="share-details-title">{link.title}</h2>
              <span className={"pill " + link.state}>{SHARE_STATES[link.state]}</span>
            </div>
            <button type="button" className="icon-action" aria-label="Cerrar detalles" onClick={close}>
              <X size={18} />
            </button>
          </div>
          <div className="share-modal-grid">
            <div>
              <small>{link.issued ? "Emitido" : "Preparación"}</small>
              <p>{formatDateTime(link.issued ?? link.created)}</p>
            </div>
            <div>
              <small>Vencimiento</small>
              <p>{link.expires ? formatDateTime(link.expires) : "—"}</p>
            </div>
            <div>
              <small>Actividad</small>
              <p>
                {link.visits} accesos · {link.downloads} descargas
              </p>
            </div>
            <div>
              <small>Almacenamiento temporal</small>
              <p>{formatSize(link.size)}</p>
            </div>
            {link.files > 0 && (
              <div>
                <small>Entregas recibidas</small>
                <p>
                  {link.received}/{link.files} · {formatSize(link.used)} de {formatSize(link.bytes)}
                </p>
              </div>
            )}
          </div>
          {link.versions.length > 0 && (
            <div className="share-modal-versions">
              <small>Versiones compartidas ({link.versions.length})</small>
              <ul className="ix-scroll">
                {link.versions.map((id) => {
                  const v = rows.find((r) => r.id === id);
                  return <li key={id}>{v ? `${v.fileName} · v${v.number}` : "Versión no disponible"}</li>;
                })}
              </ul>
            </div>
          )}
          <div className="tools share-modal-foot">
            <button type="button" onClick={close}>
              Cerrar
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
