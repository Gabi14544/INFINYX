import { ArrowRightLeft, Fingerprint, Copy, CheckCircle, AlertCircle } from "lucide-react";
import { useState } from "react";
import { formatDateTime, formatSize } from "../vault/utils/formatters";
import { compare, type Version } from "./model";

export function CopyText({ value, label }: { value: string; label: string }) {
  const [status, set] = useState("");
  return (
    <button
      type="button"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set("Copiado");
        } catch {
          set("Copiá manualmente");
        }
        setTimeout(() => set(""), 2400);
      }}
    >
      <Copy size={15} />
      {status || "Copiar"}
    </button>
  );
}
const messages = {
  same: "Seleccionaste dos veces la misma versión.",
  invalid: "No se pudo verificar una de las huellas.",
  equal: "Contenido idéntico",
  different: "Contenido diferente",
};
function Select({ rows, label, value, onChange }: { rows: Version[]; label: string; value: string; onChange: (id: string) => void }) {
  const selected = rows.find((v) => v.id === value);
  const [q, search] = useState("");
  const docs = [...new Map(rows.map((v) => [v.document, v])).values()].filter(
    (v) => v.document === selected?.document || v.name.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <section className="panel flow">
      <small>Documento {label}</small>
      <label>
        Buscar por nombre
        <input placeholder="Nombre del documento" value={q} onChange={(e) => search(e.target.value)} />
      </label>
      <label>
        Archivo {label}
        <select value={selected?.document ?? ""} onChange={(e) => onChange(rows.find((v) => v.document === e.target.value)?.id ?? "")}>
          <option value="">Elegir documento</option>
          {docs.map((d) => (
            <option key={d.document} value={d.document}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Versión {label}
        <select disabled={!selected} value={value} onChange={(e) => onChange(e.target.value)}>
          {!selected && <option value="">Elegir versión</option>}
          {rows
            .filter((v) => v.document === selected?.document)
            .map((v) => (
              <option value={v.id} key={v.id}>
                Versión {v.number}
              </option>
            ))}
        </select>
      </label>
      {selected && (
        <p>
          {formatDateTime(selected.date)} · {selected.size ? formatSize(selected.size) : "Sin datos"}
        </p>
      )}
    </section>
  );
}
export default function Comparison({ rows }: { rows: Version[] }) {
  const [ids, choose] = useState(["", ""]);
  const [epoch, reset] = useState(0);
  const [done, show] = useState(false);
  const [a, b] = ids.map((id) => rows.find((v) => v.id === id));
  const result = done && a && b ? compare(a, b) : null;
  function set(values: string[]) {
    choose(values);
    show(false);
  }
  return (
    <div className="exchange">
      <p>Compará las huellas SHA-256 registradas al subir cada versión. Las carpetas se comparan por su ZIP.</p>
      {!rows.length ? (
        <div className="blank">Subí un documento para empezar.</div>
      ) : (
        <>
          <div className="pairs">
            {ids.map((id, i) => (
              <Select
                rows={rows}
                key={epoch + "-" + i}
                value={id}
                label={i ? "B" : "A"}
                onChange={(v) => set(ids.map((x, j) => (i === j ? v : x)))}
              />
            ))}
          </div>
          <div className="tools">
            <button className="primary" disabled={!a || !b} onClick={() => show(true)}>
              <Fingerprint size={18} /> Comparar documentos
            </button>
            <button
              onClick={() => {
                reset(epoch + 1);
                set([...ids].reverse());
              }}
            >
              <ArrowRightLeft size={16} /> Intercambiar
            </button>
            <button
              onClick={() => {
                reset(epoch + 1);
                set(["", ""]);
              }}
            >
              Limpiar
            </button>
          </div>
          {result && a && b && (
            <section className={"panel flow verdict " + result} role="status">
              <h2>
                {result === "equal" ? <CheckCircle /> : <AlertCircle />} {messages[result]}
              </h2>
              {[a, b].map((v, i) => (
                <div className="hash-line" key={i}>
                  <small>SHA-256 {i ? "B" : "A"}</small>
                  <code>{v.hash || "No disponible"}</code>
                  {v.hash && <CopyText value={v.hash} label={"Copiar huella " + (i ? "B" : "A")} />}
                </div>
              ))}
              <p>La comparación indica igualdad exacta de bytes. No mide similitud ni vuelve a descargar los archivos.</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
