import FilterBar from "./FilterBar";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { PanelLeft } from "lucide-react";
import ThemeToggle from "../../shared/components/ThemeToggle";
import type { VaultDocument } from "../../shared/types";
import { formatSize } from "../vault/utils/formatters";
import { type Library, type Save, tools, defaults, selectDocs, size } from "./model";
import FolderModal from "./FolderModal";
import CatalogTable from "./CatalogTable";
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
  footer?: ReactNode | ((section: string, visible: VaultDocument[]) => ReactNode);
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
  const [mobileOpen, setMobileOpen] = useState(false);
  function set(value: typeof defaults) {
    go(0);
    filter(value);
  }
  const [grid, toggle] = useState(false);
  const [editing, choose] = useState<VaultDocument>();
  const [rename, setRename] = useState<string>();
  const { save, toast } = useSaveNotice(persist);
  const favorites = docs.filter((d) => library.items[d.id]?.star && !library.items[d.id]?.trashed).length;
  const search = useRef<HTMLInputElement>(null);
  const { folder, section } = filters;
  const showDocumentTools = section !== "Actividad" && section !== "Seguridad" && !tools.includes(section);
  const visible = selectDocs(docs, library, filters);
  const last = Math.max(0, Math.ceil(visible.length / 50) - 1);
  const current = Math.min(last, page);
  const rows = visible.slice(current * 50, current * 50 + 50);
  const bytes = docs.reduce((n, d) => n + size(d), 0);
  const footerAction = typeof footer === "function" ? footer(section, visible) : footer;
  function navigate(next: string, nextFolder = "") {
    set({ ...defaults, section: next, folder: nextFolder });
    setMobileOpen(false);
  }
  function toggleMenu() {
    if (window.matchMedia("(max-width: 900px)").matches) setMobileOpen((v) => !v);
    else collapse((v) => !v);
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "k" && search.current) {
        e.preventDefault();
        search.current.focus();
      } else if (e.key === "Escape") {
        setMobileOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className={collapsed ? "shell folded" : "shell"}>
      <header className="bar">
        <button className="menu-toggle" aria-label="Menú" aria-expanded={mobileOpen || !collapsed} onClick={toggleMenu}>
          <PanelLeft size={17} />
        </button>
        <a className="brand" href="/">
          <img width="32" src="/favicon.svg" alt="" /> INFINYX
        </a>
        <div className="bar-right">
          <ThemeToggle />
          <div className="bar-desktop-actions">{toolbar}</div>
        </div>
      </header>
      <Sidebar
        pending={pending}
        showTools={demo || import.meta.env.VITE_ENABLE_SHARING === "1"}
        mobileOpen={mobileOpen}
        closeMobile={() => setMobileOpen(false)}
        toolbar={toolbar}
        {...{ collapsed, favorites, folder, section, navigate, disabled }}
        folders={library.folders}
        create={() => { setMobileOpen(false); setRename(""); }}
      />
      <main className="desk">
        <small>BÓVEDA / {section.toUpperCase()}</small>
        <div className="tools desk-head">
          <h1>{folder || (section === "Documentos" ? "Documentos protegidos" : section)}</h1>
          {folder && (
            <button disabled={disabled} onClick={() => setRename(folder)}>
              Renombrar carpeta
            </button>
          )}
          {showDocumentTools && <div className="desk-actions">{actions}</div>}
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
              <CatalogTable
                {...{ docs, visible, rows, grid, loading, library, save, disabled, last, current, go, selectPage, row, choose }}
                footerAction={showDocumentTools ? footerAction : null}
              />
            </>
          ))
        )}
        {editing && <Editor doc={editing} library={library} save={save} close={() => choose(undefined)} />}
      </main>
    </div>
  );
}
