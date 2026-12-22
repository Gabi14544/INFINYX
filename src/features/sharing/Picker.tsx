import { useState } from "react";
import { FileText, Search, X } from "lucide-react";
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
  const chosen = rows.filter((v) => ids.has(v.id));
  const totalBytes = chosen.reduce((n, v) => n + v.size, 0);

  function change(list: Version[], checked: boolean) {
    const next = new Set(selected);
    for (const v of list) {
      if (v.hash) {
        if (checked) next.add(v.id);
        else next.delete(v.id);
      }
    }
    set([...next]);
  }

  return (
    <div className="picker-layout">
      <div className="flow">
        <div className="picker-head">
          <div>
            <h2>Seleccionar recursos</h2>
            <p>Solo se incluyen las versiones actuales elegidas. Las incorporaciones futuras quedan fuera.</p>
          </div>
          <div className="tools picker-actions">
            <button type="button" disabled={!rows.length || rows.some((v) => !v.hash)} onClick={() => change(rows, true)}>
              Toda la bóveda actual
            </button>
            <button type="button" onClick={() => set([])}>
              Limpiar
            </button>
          </div>
        </div>
        <label className="picker-search">
          <span className="sr-only">Buscar documentos</span>
          <Search size={15} className="picker-search-icon" aria-hidden="true" />
          <input value={query} placeholder="Buscar documentos por nombre…" onChange={(e) => search(e.target.value)} />
        </label>
        <div className="pick-grid ix-scroll">
          {!docs.size && <p className="picker-empty">No hay documentos disponibles.</p>}
          {[...docs].map(([id, list]) => {
            const allChecked = list.every((v) => ids.has(v.id));
            return (
              <div key={id} className={allChecked ? "pick-card is-selected" : "pick-card"}>
                <label className="pick-card-title">
                  <input type="checkbox" checked={allChecked} onChange={(e) => change(list, e.target.checked)} />
                  <span className="doc-file-icon" aria-hidden="true">
                    <FileText size={14} />
                  </span>
                  <span className="pick-name" title={list[0]!.name}>
                    {list[0]!.name}
                  </span>
                </label>
                <div className="pick-versions">
                  {list.map((v) => (
                    <label key={v.id} className={ids.has(v.id) ? "pick-ver is-checked" : "pick-ver"}>
                      <input type="checkbox" disabled={!v.hash} checked={ids.has(v.id)} onChange={(e) => change([v], e.target.checked)} />
                      <span>
                        v{v.number} · {v.hash ? formatSize(v.size) : "Sin verificar"}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <aside className="picker-summary">
        <h3>Resumen del acceso</h3>
        <strong className="picker-count">{selected.length} versiones seleccionadas</strong>
        <span className="picker-total">Total {formatSize(totalBytes)}</span>
        <div className="picker-chips ix-scroll">
          {chosen.map((v) => (
            <div key={v.id} className="picker-chip">
              <span title={`${v.fileName} · v${v.number}`}>
                {v.fileName} · v{v.number}
              </span>
              <button type="button" aria-label={`Quitar ${v.fileName} v${v.number}`} onClick={() => change([v], false)}>
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
