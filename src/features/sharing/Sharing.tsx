import { useEffect, useState } from "react";
import { Link2, Search, ShieldCheck } from "lucide-react";
import { formatDateTime } from "../vault/utils/formatters";
import { manage, type Link, type Overview } from "./owner";
import { reason } from "./api";
import type { Version } from "../comparison/model";
import Wizard from "./Wizard";
import ShareRow, { SHARE_STATES } from "./ShareRow";
import ShareDetailsModal from "./ShareDetailsModal";

const FILTERS: Array<["all" | "active" | "expired" | "revoked", string]> = [
  ["all", "Todos"],
  ["active", "Activos"],
  ["expired", "Vencidos"],
  ["revoked", "Revocados"],
];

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
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "expired" | "revoked">("all");
  const [details, setDetails] = useState<Link | null>(null);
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
  const links: Link[] = data.links.map((l) => ({
    ...l,
    state: l.state === "active" && l.expires && Date.parse(l.expires) <= now ? "expired" : l.state,
  }));
  const q = query.trim().toLowerCase();
  const visible = links.filter((l) => {
    if (filter !== "all" && l.state !== filter) return false;
    if (!q) return true;
    const createdText = formatDateTime(l.issued ?? l.created).toLowerCase();
    const isoDate = (l.issued ?? l.created).slice(0, 10);
    return l.title.toLowerCase().includes(q) || createdText.includes(q) || isoDate.includes(q);
  });

  if (editing) {
    return (
      <Wizard
        {...{ rows, revision, demo }}
        finish={() => {
          edit(false);
          refresh();
        }}
      />
    );
  }

  return (
    <>
      <div className="tools">
        <p>Compartí archivos sin entregar la clave de tu bóveda.</p>
        <button className="primary" onClick={() => edit(true)}>
          <Link2 size={17} /> Crear enlace
        </button>
        {!demo && <button onClick={refresh}>Actualizar</button>}
      </div>

      <div className="totals share-totals">
        {(["active", "expired", "revoked"] as const).map((k) => (
          <div key={k} className={"share-kpi is-" + k}>
            <small>{SHARE_STATES[k]}s</small>
            <strong>{links.filter((l) => l.state === k).length}</strong>
          </div>
        ))}
      </div>

      <div className="share-bar">
        <label className="picker-search">
          <span className="sr-only">Buscar por nombre o fecha de creación</span>
          <Search size={15} className="picker-search-icon" aria-hidden="true" />
          <input
            value={query}
            placeholder="Buscar por nombre o fecha de creación…"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="share-tabs" role="group" aria-label="Filtrar accesos por estado">
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      {!visible.length ? (
        <div className="blank">
          <ShieldCheck size={38} />
          <h2>{!links.length ? "Sin accesos compartidos" : "Sin resultados"}</h2>
          <p>{!links.length ? "Elegí los permisos y el tiempo de acceso para tu primer invitado." : "Probá con otro nombre, fecha o estado."}</p>
        </div>
      ) : (
        <div className="catalog share-catalog">
          <div className="catalog-scroll share-scroll">
            <table>
              <thead>
                <tr>
                  {["Estado", "Nombre", "Creación", "Vencimiento", "Recursos", "Permisos", "Acciones"].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => (
                  <ShareRow key={l.id} link={l} now={now} demo={demo} onDetails={setDetails} onRevoke={(id) => void revoke(id)} />
                ))}
              </tbody>
            </table>
          </div>
          <footer className="catalog-footer">
            <span>
              Mostrando {visible.length} de {links.length} acceso{links.length === 1 ? "" : "s"}
            </span>
            <span>Al revocar, el servidor bloquea el acceso al instante</span>
          </footer>
        </div>
      )}

      <ShareDetailsModal link={details} rows={rows} close={() => setDetails(null)} />
    </>
  );
}
