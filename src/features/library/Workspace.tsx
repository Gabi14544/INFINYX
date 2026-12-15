import FilterBar from "./FilterBar";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Star, Folder, Clock, Trash2, Shield, Settings, Files, Activity, ChartPie, PanelLeft } from "lucide-react";
import ThemeToggle from "../../shared/components/ThemeToggle";
import type { VaultDocument } from "../../shared/types";
import { formatSize } from "../vault/utils/formatters";
import { type Library, changeFolder, defaults, edit, sections, selectDocs, size } from "./model";
import Editor from "./Editor";
const icons = [Files, Star, Clock, Trash2, ChartPie, Activity, Shield, Settings];
interface Props {
  docs: VaultDocument[];
  selectPage?: (ids: string[]) => void;
  library: Library;
  save: (next: Library) => void;
  toolbar: ReactNode;
  actions: ReactNode;
  notice?: ReactNode;
  loading?: boolean;
  extra?: (section: string) => ReactNode;
  row: (doc: VaultDocument, tools: ReactNode) => ReactNode;
}
export default function Workspace({ selectPage, docs, library, save, toolbar, actions, notice, loading, extra, row }: Props) {
  const [filters, filter] = useState(defaults);
  const [page, go] = useState(0);
  const [collapsed, collapse] = useState(false);
  function set(value: typeof defaults) {
    go(0);
    filter(value);
  }
  const [grid, toggle] = useState(false);
  const [editing, choose] = useState<VaultDocument>();
  const [issue, report] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const { folder, section } = filters;
  const visible = selectDocs(docs, library, filters);
  const last = Math.max(0, Math.ceil(visible.length / 50) - 1);
  const current = Math.min(last, page);
  const rows = visible.slice(current * 50, current * 50 + 50);
  const bytes = docs.reduce((n, d) => n + size(d), 0);
  function navigate(section: string, folder = "") {
    set({ ...defaults, section, folder });
    report("");
  }
  useEffect(() => {
    function focus(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k" && search.current) {
        e.preventDefault();
        search.current.focus();
      }
    }
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);
  function rename(old = "") {
    const name = prompt(old ? "Renombrar carpeta" : "Nueva carpeta", old);
    if (name === null) return;
    try {
      save(changeFolder(library, old, name));
      navigate("Documentos");
    } catch (e) {
      if (e instanceof Error) report(e.message);
    }
  }
  return (
    <div className={collapsed ? "shell folded" : "shell"}>
      <header className="bar">
        <a className="brand" href="/">
          <img width="34" src="/favicon.svg" alt="" /> INFINYX
        </a>
        <button aria-label="Menú" aria-expanded={!collapsed} onClick={() => collapse(!collapsed)}>
          <PanelLeft size={17} />
        </button>
        <ThemeToggle />
        {toolbar}
      </header>
      <aside className="rail" hidden={collapsed}>
        <small>BIBLIOTECA</small>
        {sections.map((s, i) => {
          const Icon = icons[i]!;
          return (
            <button key={s} aria-pressed={section === s && !folder} onClick={() => navigate(s)}>
              <Icon size={17} />
              {s}
            </button>
          );
        })}
        <small>CARPETAS</small>
        {library.folders.map((x) => (
          <button key={x} aria-pressed={folder === x} onClick={() => navigate("Documentos", x)}>
            <Folder size={17} />
            {x}
          </button>
        ))}
        <button onClick={() => rename()}>＋ Nueva carpeta</button>
      </aside>
      <main className="desk">
        <small>BÓVEDA / {section.toUpperCase()}</small>
        <div className="tools">
          <h1>{folder || (section === "Documentos" ? "Documentos protegidos" : section)}</h1>
          {folder && <button onClick={() => rename(folder)}>Renombrar carpeta</button>}
          {actions}
        </div>
        {notice}
        {issue && <p role="alert">{issue}</p>}
        {section === "Resumen" ? (
          <div className="steps">
            {[
              ["Documentos", docs.length],
              ["Últimas versiones", formatSize(bytes)],
              ["Carpetas", library.folders.length],
            ].map(([k, v]) => (
              <article key={k}>
                <small>{k}</small>
                <h2>{v}</h2>
              </article>
            ))}
          </div>
        ) : (
          (extra?.(section) ?? (
            <>
              <FilterBar {...{ filters, set, search, grid, toggle }} clear={() => navigate(section, folder)} />
              {section === "Papelera" && <p>Los documentos se conservan hasta su eliminación definitiva. Siguen ocupando espacio.</p>}
              {loading ? (
                <p className="skeleton" role="status">
                  Abriendo catálogo…
                </p>
              ) : !visible.length ? (
                <div className="blank">
                  <Folder size={36} />
                  <h2>{!docs.length ? "Tu bóveda está vacía" : "Sin resultados"}</h2>
                  <p>{docs.length ? "Cambia la vista o los filtros." : "Sube un archivo de prueba para comenzar."}</p>
                </div>
              ) : (
                <div className={grid ? "catalog cards" : "catalog"}>
                  {(last > 0 || selectPage) && (
                    <div className="tools px-3">
                      {selectPage && <button onClick={() => selectPage(rows.map((d) => d.id))}>Seleccionar página</button>}
                      {last > 0 && (
                        <>
                          <button disabled={!current} onClick={() => go(current - 1)}>
                            Anterior
                          </button>
                          <span>
                            {current + 1} / {last + 1}
                          </span>
                          <button disabled={current === last} onClick={() => go(current + 1)}>
                            Siguiente
                          </button>
                        </>
                      )}
                    </div>
                  )}
                  <table>
                    <thead>
                      <tr>
                        {["Elegir", "Nombre", "Versión", "SHA-256", "Tamaño", "Fecha", "Acciones"].map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((d) => {
                        const item = library.items[d.id];
                        return row(
                          d,
                          <>
                            <button
                              aria-label={"Favorito " + d.name}
                              aria-pressed={!!item?.star}
                              onClick={() => save(edit(library, d.id, { star: !item?.star }))}
                            >
                              <Star size={17} fill={item?.star ? "currentColor" : "none"} />
                            </button>
                            <button aria-label={"Organizar " + d.name} onClick={() => choose(d)}>
                              •••
                            </button>
                          </>,
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ))
        )}
        {editing && <Editor doc={editing} library={library} save={save} close={() => choose(undefined)} />}
      </main>
    </div>
  );
}
