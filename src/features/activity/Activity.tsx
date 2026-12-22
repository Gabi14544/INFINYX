import { useEffect, useState } from "react";
import { FileUp, ArrowDownToLine, Trash2, ShieldCheck, RefreshCw, History } from "lucide-react";
import { actions, describe, groupDays, emptyFilters, type Entry, type Filters } from "./model";

const icons: Record<string, typeof FileUp> = { UPLOAD: FileUp, DOWNLOAD_AUTHORIZED: ArrowDownToLine, DELETE: Trash2 };
export type FetchEvents = (filters: Filters, offset: number, signal: AbortSignal) => Promise<Entry[]>;
export const pageSize = 50;

function Timeline({ events }: { events: Entry[] }) {
  return groupDays(events).map(([day, items]) => (
    <section key={day}>
      <h3>{day}</h3>
      <ol>
        {items.map((e) => {
          const action = describe(e.action);
          const Icon = icons[action.key] ?? ShieldCheck;
          return (
            <li key={e.id}>
              <span className={"stamp " + action.color}>
                <Icon size={17} />
              </span>
              <div>
                <strong>{action.label}</strong>
                <span>{action.note}</span>
              </div>
              <time dateTime={e.created_at}>{new Date(e.created_at).toLocaleTimeString("es-ES", { hour12: false })}</time>
            </li>
          );
        })}
      </ol>
    </section>
  ));
}
export default function Activity({ load }: { load: FetchEvents }) {
  const [filters, set] = useState(emptyFilters);
  const [offset, move] = useState(0);
  const [generation, retry] = useState(0);
  const [events, show] = useState<Entry[]>([]);
  const [more, expand] = useState(false);
  const [state, status] = useState<"loading" | "error" | "done">("loading");
  function refresh(next: Filters) {
    show([]);
    move(0);
    status("loading");
    set(next);
    retry((n) => n + 1);
  }
  useEffect(() => {
    const controller = new AbortController();
    void load(filters, offset, controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) return;
        expand(rows.length > pageSize);
        show((prev) => Array.from(new Map([...prev, ...rows.slice(0, pageSize)].map((e) => [e.id, e])).values()));
        status("done");
      })
      .catch(() => {
        if (!controller.signal.aborted) status("error");
      });
    return () => controller.abort();
  }, [load, filters, offset, generation]);
  return (
    <div className="activity">
      <div className="metrics">
        {actions.slice(0,3).map((a) => {
          const Icon = icons[a.key]!;
          return (
            <div key={a.key}>
              <span className={"stamp " + a.color}>
                <Icon size={20} />
              </span>
              <span>{a.category}</span>
              <strong>{state === "loading" && !offset ? "—" : events.filter((e) => e.action === a.key).length}</strong>
            </div>
          );
        })}
      </div>
      <section className="panel ledger">
        <header>
          <div>
            <h2>Historial de actividad</h2>
            <span role="status">{events.length} eventos cargados · Hora local</span>
          </div>
          <button onClick={() => refresh(filters)} disabled={state === "loading"}>
            <RefreshCw size={16} />
            Actualizar
          </button>
        </header>
        <div className="event-filters">
          <select aria-label="Acción" value={filters.action} onChange={(e) => refresh({ ...filters, action: e.target.value })}>
            <option value="">Todas las acciones</option>
            {actions.map((a) => (
              <option key={a.key} value={a.key}>
                {a.category}
              </option>
            ))}
          </select>
          <input
            aria-label="Fecha de actividad"
            type="date"
            value={filters.day}
            onChange={(e) => refresh({ ...filters, day: e.target.value })}
          />
          {(filters.day || filters.action) && <button onClick={() => refresh(emptyFilters)}>Limpiar</button>}
        </div>
        <div className="activity-scroll ix-scroll">
          <Timeline events={events} />
          {state === "loading" && <div className="skeleton">Consultando actividad…</div>}
          {state === "error" && (
            <div role="alert">
              No se pudo cargar la actividad.
              <button
                onClick={() => {
                  status("loading");
                  retry((n) => n + 1);
                }}
              >
                Reintentar
              </button>
            </div>
          )}
          {state === "done" && !events.length && (
            <div className="blank">
              <History />
              Sin eventos para mostrar
            </div>
          )}
          {state === "done" && more && (
            <button
              onClick={() => {
                status("loading");
                move(offset + pageSize);
              }}
            >
              Cargar más
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
