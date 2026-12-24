import { useState } from "react";
import { Inbox as Tray, Info, Search } from "lucide-react";
import type { Library, Save } from "../library/model";
import type { Delivery, Overview } from "../sharing/owner";
import InboxRow from "./InboxRow";

type Props = { data: Overview; library: Library; save: Save; refresh: () => void };

export default function Inbox(props: Props) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const list = props.data.inbox.filter((d) => {
    if (!q) return true;
    const title = props.data.links.find((l) => l.id === d.link)?.title ?? "";
    return title.toLowerCase().includes(q) || d.delivered.slice(0, 10).includes(q);
  });

  const groups = new Map<string, Delivery[]>();
  for (const item of list) {
    const label = props.data.links.find((l) => l.id === item.link)?.title || "Acceso temporal";
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(item);
  }

  return (
    <div className="flow">
      <div className="inbox-banner">
        <Info size={16} aria-hidden="true" />
        <span>Conservamos las entregas 7 días. Aceptá solo archivos de confianza.</span>
      </div>
      <div className="share-bar">
        <label className="picker-search">
          <span className="sr-only">Buscar entregas</span>
          <Search size={15} className="picker-search-icon" aria-hidden="true" />
          <input value={query} placeholder="Buscar por acceso o fecha…" onChange={(e) => setQuery(e.target.value)} />
        </label>
        <button onClick={props.refresh}>Actualizar</button>
      </div>
      {list.length ? (
        <div className="catalog inbox-catalog">
          <div className="catalog-scroll inbox-scroll">
            {[...groups].map(([groupTitle, items]) => (
              <section key={groupTitle} className="inbox-group">
                <header className="inbox-group-head">
                  <strong>{groupTitle}</strong>
                  <span>{items.length}</span>
                </header>
                {items.map((d) => (
                  <InboxRow key={d.id} d={d} {...props} />
                ))}
              </section>
            ))}
          </div>
          <footer className="catalog-footer">
            <span>
              {list.length} entrega{list.length === 1 ? "" : "s"} pendiente{list.length === 1 ? "" : "s"}
            </span>
            <span>Descifrado local antes de guardar</span>
          </footer>
        </div>
      ) : (
        <div className="blank">
          <Tray size={35} />
          <h2>{props.data.inbox.length ? "Sin resultados" : "Sin entregas pendientes"}</h2>
          {props.data.inbox.length > 0 && <p>Probá con otro nombre de acceso o fecha.</p>}
        </div>
      )}
    </div>
  );
}
