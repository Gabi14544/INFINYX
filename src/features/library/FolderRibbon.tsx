import { Folder, LayoutGrid, List, Pencil, Trash2 } from "lucide-react";
import type { VaultDocument } from "../../shared/types";
import type { Library } from "./model";

export type ViewMode = "cards" | "list";

type Props = {
  section: string;
  folder: string;
  docs: VaultDocument[];
  library: Library;
  disabled: boolean;
  viewMode: ViewMode;
  onViewChange: (mode: ViewMode) => void;
  navigate: (section: string, folder?: string) => void;
  onCreate: () => void;
  onRename: (name: string) => void;
  onDelete: (name: string) => void;
};

export default function FolderRibbon({
  section,
  folder,
  docs,
  library,
  disabled,
  viewMode,
  onViewChange,
  navigate,
  onCreate,
  onRename,
  onDelete,
}: Props) {
  const showFolders = section === "Documentos" || section === "Favoritos" || section === "Recientes";
  const countIn = (name: string) =>
    docs.filter((d) => library.items[d.id]?.folder === name && !library.items[d.id]?.trashed).length;

  return (
    <div className="folder-ribbon">
      {showFolders && (
        <div className="folder-chips" role="group" aria-label="Carpetas">
          <button
            type="button"
            className="folder-chip"
            aria-pressed={!folder && section === "Documentos"}
            onClick={() => navigate("Documentos", "")}
          >
            <span>Todas</span>
          </button>
          {library.folders.map((name) => (
            <button
              key={name}
              type="button"
              className="folder-chip"
              aria-pressed={folder === name}
              onClick={() => navigate("Documentos", name)}
            >
              <Folder size={13} aria-hidden="true" />
              <span>{name}</span>
              <span className="folder-count" aria-hidden="true">
                {countIn(name)}
              </span>
            </button>
          ))}
          <button type="button" className="folder-chip folder-chip-add" disabled={disabled} onClick={onCreate}>
            ＋ Nueva carpeta
          </button>
          {folder && (
            <div className="folder-context-actions">
              <button
                type="button"
                className="folder-chip"
                disabled={disabled}
                onClick={() => onRename(folder)}
              >
                <Pencil size={13} aria-hidden="true" />
                <span>Renombrar carpeta</span>
              </button>
              <button
                type="button"
                className="folder-chip folder-chip-danger"
                disabled={disabled}
                onClick={() => onDelete(folder)}
              >
                <Trash2 size={13} aria-hidden="true" />
                <span>Borrar carpeta</span>
              </button>
            </div>
          )}
        </div>
      )}
      <div className="view-toggle" role="group" aria-label="Tipo de visualización">
        <button
          type="button"
          className="view-toggle-btn"
          aria-pressed={viewMode === "cards"}
          onClick={() => onViewChange("cards")}
        >
          <LayoutGrid size={14} aria-hidden="true" />
          <span>Tarjetas</span>
        </button>
        <button
          type="button"
          className="view-toggle-btn"
          aria-pressed={viewMode === "list"}
          onClick={() => onViewChange("list")}
        >
          <List size={14} aria-hidden="true" />
          <span>Lista</span>
        </button>
      </div>
    </div>
  );
}
