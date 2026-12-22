import { ArrowDownToLine, ArrowUpFromLine, Clock, Info } from "lucide-react";
import { formatDateTime } from "../vault/utils/formatters";
import { remaining } from "./api";
import type { Link } from "./owner";

export const SHARE_STATES: Record<Link["state"], string> = {
  active: "Activo",
  preparing: "Preparando",
  expired: "Vencido",
  revoked: "Revocado",
  error: "Error",
};

type Props = {
  link: Link;
  now: number;
  demo: boolean;
  onDetails: (link: Link) => void;
  onRevoke: (id: string) => void;
};

export default function ShareRow({ link: l, now, demo, onDetails, onRevoke }: Props) {
  const soon = l.state === "active" && l.expires !== null && Date.parse(l.expires) - now <= 300000;
  return (
    <tr className="share-row">
      <td className="whitespace-nowrap">
        <span className={"pill " + l.state}>{SHARE_STATES[l.state]}</span>
      </td>
      <td className="share-title-cell">
        <strong title={l.title}>{l.title}</strong>
      </td>
      <td className="doc-meta">{formatDateTime(l.issued ?? l.created)}</td>
      <td className="whitespace-nowrap">
        {l.state === "active" && l.expires ? (
          <strong className={soon ? "soon" : "timer"}>
            <Clock size={14} aria-hidden="true" /> {remaining(l.expires, now)}
          </strong>
        ) : (
          <span className="doc-meta">{l.expires ? formatDateTime(l.expires) : "—"}</span>
        )}
      </td>
      <td className="doc-meta">
        {l.versions.length > 0 ? `${l.versions.length} ver.` : ""}
        {l.versions.length > 0 && l.files > 0 ? " · " : ""}
        {l.files > 0 ? `${l.received}/${l.files} rec.` : ""}
      </td>
      <td className="whitespace-nowrap">
        <span className="share-perms">
          {l.versions.length > 0 && (
            <span title="Descarga">
              <ArrowDownToLine size={14} />
            </span>
          )}
          {l.files > 0 && (
            <span title="Subida">
              <ArrowUpFromLine size={14} />
            </span>
          )}
        </span>
      </td>
      <td className="doc-actions-cell">
        <div className="doc-actions">
          <button type="button" className="share-detail-btn" onClick={() => onDetails(l)}>
            <Info size={14} aria-hidden="true" /> Detalles
          </button>
          {!demo && ["active", "preparing"].includes(l.state) && (
            <button type="button" className="danger-btn" onClick={() => onRevoke(l.id)}>
              Revocar acceso
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}
