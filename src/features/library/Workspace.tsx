import FilterBar from "./FilterBar";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Folder, PanelLeft } from "lucide-react";
import ThemeToggle from "../../shared/components/ThemeToggle";
import type { VaultDocument } from "../../shared/types";
import { formatSize } from "../vault/utils/formatters";
import { type Library, type Save, tools, defaults, selectDocs, size } from "./model";
import FolderModal from "./FolderModal";
import LibraryTools from "./LibraryTools";
import Editor from "./Editor";
import { useSaveNotice } from "./useSaveNotice";
import Sidebar from "./Sidebar";
interface Props {
  pending?: number;
  demo?: boolean;
  docs: VaultDocument[];
  selectPage?: (ids: string[]) => void;
  library: Library;
  save: Save;
  disabled?: boolean;
  footer?: ReactNode;
  toolbar: ReactNode;
  actions: ReactNode;
  notice?: ReactNode;
  loading?: boolean;
  extra?: (section: string) => ReactNode;
  row: (doc: VaultDocument, tools: ReactNode) => ReactNode;
}
export default function Workspace({
  disabled = false,
  pending = 0,
  demo = false,
  footer,
  selectPage,
  docs,
  library,
  save: persist,
  toolbar,
  actions,
  notice,
  loading,
  extra,
  row,
}: Props) {
  const [filters, filter] = useState(defaults);
  const [page, go] = useState(0);
  const [collapsed, collapse] = useState(false);
  function set(value: typeof defaults) {
    go(0);
    filter(value);
  }
  const [grid, toggle] = useState(false);
  const [editing, choose] = useState<VaultDocument>();
  const [rename, setRename] = useState<string>();
  const {save,toast} = useSaveNotice(persist);
  const favorites = docs.filter((d) => library.items[d.id]?.star && !library.items[d.id]?.trashed).length;
  const search = useRef<HTMLInputElement>(null);
  const { folder, section } = filters;
  const showDocumentTools = section !== "Actividad" && section !== "Seguridad" && !tools.includes(section);
  const visible = selectDocs(docs, library, filters);
  const last = Math.max(0, Math.ceil(visible.length / 50) - 1);
  const current = Math.min(last, page);
  const rows = visible.slice(current * 50, current * 50 + 50);
  const bytes = docs.reduce((n, d) => n + size(d), 0);
  function navigate(section: string, folder = "") {
    set({ ...defaults, section, folder });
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
      <Sidebar
        pending={pending}
        showTools={demo || import.meta.env.VITE_ENABLE_SHARING === "1"}
        {...{ collapsed, favorites, folder, section, navigate, disabled }}
        folders={library.folders}
        create={() => setRename("")}
      />
      <main className="desk">
        <small>BÓVEDA / {section.toUpperCase()}</small>
        <div className="tools">
          <h1>{folder || (section === "Documentos" ? "Documentos protegidos" : section)}</h1>
          {folder && (
            <button disabled={disabled} onClick={() => setRename(folder)}>
              Renombrar carpeta
            </button>
          )}
          {showDocumentTools && actions}
        </div>
        {showDocumentTools && notice}
        {toast && (
          <div className="save-toast" role="status">
            {toast}
          </div>
        )}
        {rename !== undefined && (
          <FolderModal
            library={library}
            old={rename}
            save={save}
            close={() => setRename(undefined)}
            done={(name) => {
              setRename(undefined);
              navigate("Documentos", rename ? name : "");
            }}
          />
        )}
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
              <FilterBar count={visible.length} {...{ filters, set, search, grid, toggle }} clear={() => navigate(section, folder)} />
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
                      {rows.map((d) =>
                        row(d, <LibraryTools doc={d} library={library} disabled={disabled} save={save} open={() => choose(d)} />),
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ))
        )}
        {editing && <Editor doc={editing} library={library} save={save} close={() => choose(undefined)} />}
        {showDocumentTools && footer}
      </main>
    </div>
  );
}
