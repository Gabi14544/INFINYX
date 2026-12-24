import { useState, useEffect, useRef, type ReactNode } from "react";
import type { VaultDocument } from "../../shared/types";
import { formatSize } from "../vault/utils/formatters";
import { type Library, type Save, tools, defaults, selectDocs, size } from "./model";
import { groupOf } from "./navigation";
import EditorialHeader from "./EditorialHeader";
import SectionSubnav from "./SectionSubnav";
import FolderRibbon, { type ViewMode } from "./FolderRibbon";
import FilterBar from "./FilterBar";
import FolderModal from "./FolderModal";
import DeleteFolderModal from "./DeleteFolderModal";
import CatalogTable from "./CatalogTable";
import Editor from "./Editor";
import { useSaveNotice } from "./useSaveNotice";

interface Props {
  pending?: number;
  demo?: boolean;
  docs: VaultDocument[];
  selectPage?: (ids: string[]) => void;
  library: Library;
  save: Save;
  disabled?: boolean;
  footer?: ReactNode | ((section: string, visible: VaultDocument[], folder: string) => ReactNode);
  toolbar: ReactNode;
  actions: ReactNode;
  notice?: ReactNode;
  loading?: boolean;
  extra?: (section: string) => ReactNode;
  row: (doc: VaultDocument, tools: ReactNode) => ReactNode;
  card?: (doc: VaultDocument, tools: ReactNode) => ReactNode;
}

const VIEW_KEY = "infinyx-view";
function readInitialView(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

export default function Workspace({
  disabled = false, pending = 0, demo = false, footer, selectPage, docs, library, save: persist,
  toolbar, actions, notice, loading, extra, row, card,
}: Props) {
  const [filters, filter] = useState(defaults);
  const [page, go] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(readInitialView);
  const [editing, choose] = useState<VaultDocument>();
  const [rename, setRename] = useState<string>();
  const [deleteFolder, setDeleteFolder] = useState<string>();
  const { save, toast } = useSaveNotice(persist);
  const search = useRef<HTMLInputElement>(null);

  const { folder, section } = filters;
  const activeGroup = groupOf(section);
  const isLibrary = activeGroup === "Biblioteca";
  const showTools = demo || import.meta.env.VITE_ENABLE_SHARING === "1";
  const showDocumentTools = isLibrary;
  const favorites = docs.filter((d) => library.items[d.id]?.star && !library.items[d.id]?.trashed).length;
  const trashed = docs.filter((d) => Boolean(library.items[d.id]?.trashed)).length;
  const liveDocs = docs.filter((d) => !library.items[d.id]?.trashed);
  const visible = selectDocs(docs, library, filters);
  const last = Math.max(0, Math.ceil(visible.length / 50) - 1);
  const current = Math.min(last, page);
  const rows = visible.slice(current * 50, current * 50 + 50);
  const bytes = liveDocs.reduce((n, d) => n + size(d), 0);

  function set(value: typeof defaults) {
    go(0);
    filter(value);
  }
  function navigate(next: string, nextFolder = "") {
    set({ ...defaults, section: next, folder: nextFolder });
    setMobileOpen(false);
  }
  function changeView(mode: ViewMode) {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }

  const footerAction =
    section === "Documentos" && folder ? (
      <button type="button" className="danger-btn" disabled={disabled} onClick={() => setDeleteFolder(folder)}>
        Borrar carpeta
      </button>
    ) : typeof footer === "function" ? (
      footer(section, visible, folder)
    ) : (
      footer
    );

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

  const heading = folder || (section === "Documentos" ? "Documentos protegidos" : section);
  return (
    <div className="shell">
      <EditorialHeader
        {...{ section, folder, showTools, pending, favorites, trashed, disabled, mobileOpen, setMobileOpen, navigate, toolbar }}
        folders={library.folders}
        createFolder={() => { setMobileOpen(false); setRename(""); }}
      />
      <main className="desk">
        <div className="desk-top">
          <small>BÓVEDA / {activeGroup.toUpperCase()} / {(folder || section).toUpperCase()}</small>
          <div className="tools desk-head">
            <h1>{heading}</h1>
            {showDocumentTools && <div className="desk-actions">{actions}</div>}
          </div>
          {showDocumentTools && notice}
          {section === "Documentos" && !folder && (
            <div className="ivory-kpis" aria-label="Resumen de la bóveda">
              {[
                ["Documentos", liveDocs.length],
                ["Espacio usado", formatSize(bytes)],
                ["Carpetas", library.folders.length],
                ["Favoritos", favorites],
              ].map(([k, v]) => (
                <article key={String(k)}>
                  <small>{k}</small>
                  <strong>{v}</strong>
                </article>
              ))}
            </div>
          )}
        </div>
        <SectionSubnav {...{ section, folder, favorites, trashed, pending, navigate }} />
        {toast && <div className="save-toast" role="status">{toast}</div>}
        {rename !== undefined && (
          <FolderModal
            library={library} old={rename} save={save} close={() => setRename(undefined)}
            done={(name) => { setRename(undefined); navigate("Documentos", rename ? name : ""); }}
          />
        )}
        {deleteFolder && (
          <DeleteFolderModal
            folder={deleteFolder} library={library} save={save} close={() => setDeleteFolder(undefined)}
            done={() => { setDeleteFolder(undefined); navigate("Documentos", ""); }}
          />
        )}
        <div className="desk-stage">
          {section === "Resumen" ? (
            <div className="steps">
              {[
                ["Documentos", docs.length],
                ["Últimas versiones", formatSize(docs.reduce((n, d) => n + size(d), 0))],
                ["Carpetas", library.folders.length],
              ].map(([k, v]) => (
                <article key={String(k)}>
                  <small>{k}</small>
                  <h2>{v}</h2>
                </article>
              ))}
            </div>
          ) : (
            (extra?.(section) ?? (
              <>
                <FolderRibbon
                  {...{ section, folder, docs, library, disabled, viewMode, navigate }}
                  onViewChange={changeView}
                  onCreate={() => setRename("")}
                  onRename={(name) => setRename(name)}
                  onDelete={(name) => setDeleteFolder(name)}
                />
                <FilterBar count={visible.length} {...{ filters, set, search }} clear={() => navigate(section, folder)} />
                {section === "Papelera" && (
                  <p className="trash-note">Los documentos se conservan hasta su eliminación definitiva. Siguen ocupando espacio.</p>
                )}
                <CatalogTable
                  {...{ docs, visible, rows, loading, library, save, disabled, last, current, go, selectPage, row, card, viewMode, choose }}
                  footerAction={showDocumentTools && !tools.includes(section) ? footerAction : null}
                />
              </>
            ))
          )}
        </div>
        {editing && <Editor doc={editing} library={library} save={save} close={() => choose(undefined)} />}
      </main>
    </div>
  );
}
