import { Search, List, LayoutGrid, ArrowUp, ArrowDown, SlidersHorizontal, X, ChevronDown } from "lucide-react";
import type { RefObject } from "react";
import type { Filters } from "./model";
type Props = {
  filters: Filters;
  set: (f: Filters) => void;
  search: RefObject<HTMLInputElement | null>;
  grid: boolean;
  toggle: (v: boolean) => void;
  clear: () => void;
  count: number;
};
const types = { pdf: "PDF", "image/": "Imágenes", "text/": "Texto", zip: "ZIP" };
const versions = { one: "Una versión", multi: "Varias versiones" };

export default function FilterBar({ filters: f, set, search, grid, toggle, clear, count }: Props) {
  const fields: [keyof Filters, string | undefined][] = [
    ["q", f.q],
    ["since", f.since && "Desde " + f.since],
    ["min", f.min && f.min + " KiB o más"],
    ["type", types[f.type as keyof typeof types]],
    ["versions", versions[f.versions as keyof typeof versions]],
  ];
  const active = fields.filter(([, value]) => value);
  return (
    <section className="panel filters" aria-label="Buscar y filtrar">
      <div className="search-line">
        <label className="search-field">
          <Search size={18} />
          <input
            ref={search}
            type="search"
            aria-label="Buscar documentos"
            placeholder="Nombre, etiqueta o huella"
            value={f.q}
            onChange={(e) => set({ ...f, q: e.target.value })}
          />
          <kbd>Ctrl K</kbd>
        </label>
        <select
          aria-label="Orden"
          value={f.order}
          onChange={(e) => set({ ...f, order: e.target.value, ascending: e.target.value === "Nombre" })}
        >
          <option>Fecha</option>
          <option>Nombre</option>
          <option>Tamaño</option>
        </select>
        <button
          title={f.ascending ? "Cambiar a descendente" : "Cambiar a ascendente"}
          onClick={() => set({ ...f, ascending: !f.ascending })}
        >
          {f.ascending ? <ArrowUp size={18} /> : <ArrowDown size={18} />}
        </button>
        <button aria-label={grid ? "Lista" : "Cuadrícula"} onClick={() => toggle(!grid)}>
          {grid ? <List size={18} /> : <LayoutGrid size={18} />}
        </button>
      </div>
      <details>
        <summary>
          <SlidersHorizontal size={16} />
          <span>Filtros</span>
          {active.length > 0 && <b>{active.length}</b>}
          <ChevronDown size={15} />
          <span role="status">
            {count} {count === 1 ? "documento" : "documentos"}
          </span>
        </summary>
        <div className="filter-fields">
          <label>
            Desde
            <input type="date" value={f.since} onChange={(e) => set({ ...f, since: e.target.value })} />
          </label>
          <label>
            Tamaño mínimo (KiB)
            <input
              type="number"
              min="0"
              placeholder="0"
              value={f.min}
              onChange={(e) => set({ ...f, min: e.target.value && String(Math.max(0, Number(e.target.value))) })}
            />
          </label>
          <label>
            Tipo
            <select aria-label="Tipo" value={f.type} onChange={(e) => set({ ...f, type: e.target.value })}>
              <option value="">Todos los tipos</option>
              {Object.entries(types).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Versiones
            <select aria-label="Versiones" value={f.versions} onChange={(e) => set({ ...f, versions: e.target.value })}>
              <option value="">Todas las versiones</option>
              {Object.entries(versions).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button onClick={clear}>Limpiar</button>
        </div>
      </details>
      {active.length > 0 && (
        <div className="tools chips">
          {active.map(([key, value]) => (
            <button key={key} aria-label={"Quitar filtro " + value} onClick={() => set({ ...f, [key]: "" })}>
              {value}
              <X size={14} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
