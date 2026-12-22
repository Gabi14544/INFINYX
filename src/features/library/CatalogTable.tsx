import { Folder } from "lucide-react";
import type { ReactNode } from "react";
import type { VaultDocument } from "../../shared/types";
import { formatSize } from "../vault/utils/formatters";
import type { Library, Save } from "./model";
import LibraryTools from "./LibraryTools";

type Props = {
  docs: VaultDocument[];
  visible: VaultDocument[];
  rows: VaultDocument[];
  grid: boolean;
  loading?: boolean;
  library: Library;
  save: Save;
  disabled: boolean;
  last: number;
  current: number;
  go: (page: number) => void;
  selectPage?: (ids: string[]) => void;
  row: (doc: VaultDocument, tools: ReactNode) => ReactNode;
  choose: (doc: VaultDocument) => void;
  footerAction?: ReactNode;
};

export default function CatalogTable({
  docs,
  visible,
  rows,
  grid,
  loading,
  library,
  save,
  disabled,
  last,
  current,
  go,
  selectPage,
  row,
  choose,
  footerAction,
}: Props) {
  if (loading) {
    return (
      <p className="skeleton" role="status">
        Abriendo catálogo…
      </p>
    );
  }
  if (!visible.length) {
    return (
      <>
        <div className="blank">
          <Folder size={36} />
          <h2>{!docs.length ? "Tu bóveda está vacía" : "Sin resultados"}</h2>
          <p>{docs.length ? "Cambia la vista o los filtros." : "Sube un archivo de prueba para comenzar."}</p>
        </div>
        {footerAction && (
          <footer className="catalog-footer catalog-footer-standalone">
            <span>0 documentos</span>
            {footerAction}
          </footer>
        )}
      </>
    );
  }
  const visibleBytes = visible.reduce((n, d) => n + (d.latestVersion?.file_size ?? 0), 0);
  return (
    <div className={grid ? "catalog cards" : "catalog"}>
      {(last > 0 || selectPage) && (
        <div className="tools catalog-toolbar">
          {selectPage && <button onClick={() => selectPage(rows.map((d) => d.id))}>Seleccionar página</button>}
          {last > 0 && (
            <>
              <button disabled={!current} onClick={() => go(current - 1)}>Anterior</button>
              <span>{current + 1} / {last + 1}</span>
              <button disabled={current === last} onClick={() => go(current + 1)}>Siguiente</button>
            </>
          )}
        </div>
      )}
      <div className="catalog-scroll">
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
      <footer className="catalog-footer">
        <span>
          {visible.length} documento{visible.length === 1 ? "" : "s"} · {formatSize(visibleBytes)}
        </span>
        {footerAction}
      </footer>
    </div>
  );
}
