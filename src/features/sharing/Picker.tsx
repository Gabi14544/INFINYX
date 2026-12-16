import { useState } from "react";
import type { Version } from "../comparison/model";
import { formatSize } from "../vault/utils/formatters";
export default function Picker({ rows, selected, set }: { rows: Version[]; selected: string[]; set: (ids: string[]) => void }) {
  const [query, search] = useState("");
  const docs = new Map<string, Version[]>();
  for (const row of rows) {
    if (!row.name.toLowerCase().includes(query.toLowerCase())) continue;
    if (!docs.has(row.document)) docs.set(row.document, []);
    docs.get(row.document)!.push(row);
  }
  const ids = new Set(selected);
  function change(list: Version[], checked: boolean) {
    const next = new Set(selected);
    for (const v of list)
      if (v.hash) {
        if (checked) next.add(v.id);
        else next.delete(v.id);
      }
    set([...next]);
  }
  return (
    <div className="flow">
      <h2>Seleccionar recursos</h2>
      <p>Solo se incluyen las versiones actuales elegidas. Las incorporaciones futuras quedan fuera.</p>
      <div className="tools">
        <button type="button" disabled={!rows.length || rows.some((v) => !v.hash)} onClick={() => change(rows, true)}>
          Toda la bóveda actual
        </button>
        <button type="button" onClick={() => set([])}>
          Limpiar
        </button>
      </div>
      <label>
        Buscar documentos
        <input value={query} onChange={(e) => search(e.target.value)} />
      </label>
      <div className="pick-list">
        {!docs.size && <p>No hay documentos disponibles.</p>}
        {[...docs].map(([id, list]) => (
          <div key={id}>
            <label>
              <input type="checkbox" checked={list.every((v) => ids.has(v.id))} onChange={(e) => change(list, e.target.checked)} />
              {list[0]!.name}
            </label>
            <div className="tools">
              {list.map((v) => (
                <label key={v.id}>
                  <input type="checkbox" disabled={!v.hash} checked={ids.has(v.id)} onChange={(e) => change([v], e.target.checked)} />v
                  {v.number} · {v.hash ? formatSize(v.size) : "Sin verificar"}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <strong>{selected.length} versiones seleccionadas</strong>
    </div>
  );
}
