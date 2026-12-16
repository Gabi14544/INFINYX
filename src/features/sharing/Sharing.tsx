import { useEffect, useState } from "react";
import { Link2, Clock, ShieldCheck } from "lucide-react";
import { formatDateTime, formatSize } from "../vault/utils/formatters";
import { manage, type Overview } from "./owner";
import { remaining, reason } from "./api";
import type { Version } from "../comparison/model";
import Wizard from "./Wizard";
const states = { active: "Activo", preparing: "Preparando", expired: "Vencido", revoked: "Revocado", error: "Error" };
export default function Sharing({
  data,
  rows,
  revision,
  refresh,
  demo = false,
}: {
  data: Overview;
  rows: Version[];
  revision: number;
  refresh: () => void;
  demo?: boolean;
}) {
  const [editing, edit] = useState(false);
  const [error, warn] = useState("");
  const [clock, tick] = useState(Date.now);
  const offset = data.offset ?? 0;
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  async function revoke(link: string) {
    if (!confirm("¿Revocar este acceso y todas sus sesiones?")) return;
    try {
      warn("");
      await manage("revoke", { link });
      refresh();
    } catch (e) {
      warn(reason(e));
    }
  }
  const now = clock + offset;
  const links = data.links.map((l) => ({
    ...l,
    state: l.state === "active" && Date.parse(l.expires!) <= now ? ("expired" as const) : l.state,
  }));
  if (editing)
    return (
      <Wizard
        {...{ rows, revision, demo }}
        finish={() => {
          edit(false);
          refresh();
        }}
      />
    );
  return (
    <>
      <div className="tools">
        <p>Compartí archivos sin entregar la clave de tu bóveda.</p>
        <button className="primary" onClick={() => edit(true)}>
          <Link2 size={17} /> Crear enlace
        </button>
        {!demo && <button onClick={refresh}>Actualizar</button>}
      </div>
      <div className="totals">
        {(["active", "expired", "revoked"] as const).map((k) => (
          <div key={k}>
            <small>{states[k]}s</small>
            <strong>{links.filter((l) => l.state === k).length}</strong>
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {!links.length && (
        <div className="blank">
          <ShieldCheck size={38} />
          <h2>Sin accesos compartidos</h2>
          <p>Elegí los permisos y el tiempo de acceso para tu primer invitado.</p>
        </div>
      )}
      {links.map((l) => (
        <article className="panel flow" key={l.id}>
          <div className="tools">
            <h2>{l.title}</h2>
            <span className={"pill " + l.state}>{states[l.state]}</span>
            {l.state === "active" && l.expires && (
              <strong className={Date.parse(l.expires) - now <= 300000 ? "soon" : "timer"}>
                <Clock size={16} /> {remaining(l.expires, now)}
              </strong>
            )}
          </div>
          <p>
            {l.versions.length > 0 && "Descargar · " + l.versions.length + " versiones "}
            {l.files > 0 && "Subir · " + l.received + "/" + l.files + " archivos"}
          </p>
          <details>
            <summary>Detalles de acceso</summary>
            <p>
              {l.issued ? "Emitido" : "Preparación"} · {formatDateTime(l.issued ?? l.created)}{" "}
              {l.expires && " · Vence " + formatDateTime(l.expires)}
            </p>
            <p>
              {l.visits} accesos · {l.downloads} descargas autorizadas · {formatSize(l.size)} temporales
            </p>
            {l.files > 0 && (
              <p>
                Entregas · {formatSize(l.used)} de {formatSize(l.bytes)}
              </p>
            )}
            {l.versions.map((id) => {
              const v = rows.find((r) => r.id === id);
              return <p key={id}>{v ? v.fileName + " · v" + v.number : "Versión no disponible"}</p>;
            })}
          </details>
          {!demo && ["active", "preparing"].includes(l.state) && (
            <button className="negative" onClick={() => void revoke(l.id)}>
              Revocar acceso
            </button>
          )}
        </article>
      ))}
    </>
  );
}
