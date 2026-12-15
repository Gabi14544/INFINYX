import { Search, List, LayoutGrid } from "lucide-react";
import type { RefObject } from "react";
import type { Filters } from "./model";
type Props = {
  filters: Filters;
  set: (f: Filters) => void;
  search: RefObject<HTMLInputElement | null>;
  grid: boolean;
  toggle: (v: boolean) => void;
  clear: () => void;
};
export default function FilterBar({ filters: f, set, search, grid, toggle, clear }: Props) {
  return (
    <div className="panel tools filters">
      <Search size={17} />
      <input
        ref={search}
        type="search"
        aria-label="Buscar documentos"
        placeholder="Nombre, etiqueta o huella · Ctrl K"
        value={f.q}
        onChange={(e) => set({ ...f, q: e.target.value })}
      />
      <select aria-label="Orden" value={f.order} onChange={(e) => set({ ...f, order: e.target.value })}>
        <option>Fecha</option>
        <option>Nombre</option>
        <option>Tamaño</option>
      </select>
      <button aria-label={grid ? "Lista" : "Cuadrícula"} onClick={() => toggle(!grid)}>
        {grid ? <List size={17} /> : <LayoutGrid size={17} />}
      </button>
      <details>
        <summary>Filtros</summary>
        <div className="tools">
          <label>
            Desde
            <input type="date" value={f.since} onChange={(e) => set({ ...f, since: e.target.value })} />
          </label>
          <input
            type="number"
            min="0"
            placeholder="Mínimo KiB"
            aria-label="Mínimo KiB"
            value={f.min}
            onChange={(e) => set({ ...f, min: e.target.value })}
          />
          <select aria-label="Tipo" value={f.type} onChange={(e) => set({ ...f, type: e.target.value })}>
            {["", "pdf", "image/", "text/", "zip"].map((t) => (
              <option key={t} value={t}>
                {t || "Todos los tipos"}
              </option>
            ))}
          </select>
          <select aria-label="Versiones" value={f.versions} onChange={(e) => set({ ...f, versions: e.target.value })}>
            <option value="">Todas las versiones</option>
            <option value="one">Una versión</option>
            <option value="multi">Varias versiones</option>
          </select>
          <button onClick={clear}>Limpiar</button>
        </div>
      </details>
    </div>
  );
}
