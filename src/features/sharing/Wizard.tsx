import { useState, useRef, useEffect } from "react";
import { Link2, ArrowDownToLine, ArrowUpFromLine, Clock, FileText, ShieldCheck } from "lucide-react";
import AccessReceipt from "./AccessReceipt";
import WizardStepper from "./WizardStepper";
import type { Version } from "../comparison/model";
import { formatSize } from "../vault/utils/formatters";
import type { Receipt } from "./prepare";
import { reason } from "./api";
import Picker from "./Picker";

const DURATIONS: [number, string][] = [[5, "5 min"], [10, "10 min"], [20, "20 min"], [60, "60 min"], [360, "6 h"], [1440, "24 h"]];

type Props = { rows: Version[]; revision: number; finish: () => void; demo: boolean };
export default function Wizard({ rows, revision, finish, demo }: Props) {
  const [step, go] = useState(1);
  const [name, title] = useState("");
  const [download, allowDownload] = useState(true);
  const [upload, allowUpload] = useState(false);
  const [selected, set] = useState<string[]>([]);
  const [minutes, time] = useState(60);
  const [files, count] = useState(5);
  const [limit, capacity] = useState(100);
  const [error, warn] = useState("");
  const [progress, update] = useState<number | null>(null);
  const [phase, setPhase] = useState("");
  const [receipt, created] = useState<Receipt>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const selection = download ? rows.filter((v) => selected.includes(v.id)) : [];
  const size = selection.reduce((total, v) => total + v.size + 16, 0);
  const busy = progress !== null;
  if (receipt) return <AccessReceipt {...{ receipt, demo, finish }} />;
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    warn("");
    if (step < 4) return go(step === 1 && !download ? 3 : step + 1);
    if (demo) {
      created({ href: "Enlace simulado", code: "00000000", expires: new Date(Date.now() + minutes * 60000).toISOString() });
      return;
    }
    const password = String(new FormData(form).get("password") ?? "");
    form.reset();
    const job = new AbortController();
    controller.current = job;
    update(0);
    setPhase("Preparando acceso…");
    try {
      const { prepare } = await import("./prepare");
      created(
        await prepare(
          { name: name.trim(), selection, files: upload ? files : 0, bytes: upload ? limit * 1048576 : 0, minutes, revision },
          password,
          job.signal,
          update,
          setPhase,
        ),
      );
    } catch (e) {
      warn(job.signal.aborted ? "Preparación cancelada." : reason(e));
    } finally {
      controller.current = null;
      update(null);
      setPhase("");
    }
  }
  return (
    <form className="panel flow wizard" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
      <div className="wiz-header">
        <span className="doc-file-icon" aria-hidden="true"><Link2 size={16} /></span>
        <div>
          <h2>Crear acceso temporal</h2>
          <small>Paso {step} de 4</small>
        </div>
      </div>
      <WizardStepper step={step} />
      {step === 1 && (
        <div className="flow wiz-body-narrow">
          <label>
            Nombre del acceso
            <input maxLength={100} required value={name} placeholder="Ej. Documentación para contador" onChange={(e) => title(e.target.value)} />
          </label>
          <h2>Permisos del invitado</h2>
          <div className="pairs">
            <label className="permission">
              <span className="perm-icon"><ArrowDownToLine size={17} /></span>
              <span className="perm-copy"><strong>Descargar documentos</strong><span>Acceso de lectura a las versiones elegidas.</span></span>
              <input type="checkbox" checked={download} onChange={(e) => allowDownload(e.target.checked)} />
            </label>
            <label className="permission">
              <span className="perm-icon"><ArrowUpFromLine size={17} /></span>
              <span className="perm-copy"><strong>Subir archivos</strong><span>Entregas cifradas a tu Bandeja de entrada.</span></span>
              <input type="checkbox" checked={upload} onChange={(e) => allowUpload(e.target.checked)} />
            </label>
          </div>
          <p>La persona invitada nunca podrá editar ni eliminar documentos.</p>
        </div>
      )}
      {step === 2 && <Picker {...{ rows, selected, set }} />}
      {step === 3 && (
        <div className="flow wiz-body-narrow">
          <h2>Vigencia</h2>
          <div className="duration-pills">
            {DURATIONS.map(([n, label]) => (
              <button type="button" key={n} aria-pressed={n === minutes} onClick={() => time(n)}>{label}</button>
            ))}
          </div>
          <label>
            Duración en minutos
            <input type="number" required min="1" max="1440" value={minutes || ""} onChange={(e) => time(+e.target.value)} />
          </label>
          {upload && (
            <div className="pairs">
              <label>
                Cantidad de archivos
                <input type="number" required min="1" max="20" value={files || ""} onChange={(e) => count(+e.target.value)} />
              </label>
              <label>
                Espacio total en MiB
                <input type="number" required min="1" max="500" value={limit || ""} onChange={(e) => capacity(+e.target.value)} />
              </label>
            </div>
          )}
          <p>Máximo 24 horas desde la activación. Hasta 50 MiB por archivo.</p>
        </div>
      )}
      {step === 4 && (
        <div className="wiz-confirm-card">
          <div className="wiz-confirm-rows">
            <h2>{name}</h2>
            <div className="wiz-kv"><Clock size={15} /><span>Duración de {minutes} min desde la activación · Accesos múltiples</span></div>
            {download && (
              <details>
                <summary><FileText size={14} /> Descargar · {selection.length} versiones · {formatSize(size)} temporales</summary>
                <div className="wiz-version-list">{selection.map((v) => <p key={v.id}>{v.fileName} · v{v.number}</p>)}</div>
              </details>
            )}
            {upload && <div className="wiz-kv"><ArrowUpFromLine size={15} /><span>Subir hasta {files} archivos · {limit} MiB en total · 7 días de revisión</span></div>}
            <div className="wiz-kv"><ShieldCheck size={15} /><span>Quien tenga el enlace y el código podrá usar estos permisos.</span></div>
          </div>
          {!demo && (
            <label>
              Contraseña de descarga
              <input name="password" type="password" autoComplete="off" required disabled={busy} />
            </label>
          )}
          {busy && (
            <div className="wiz-progress">
              <progress value={progress} max={Math.max(1, selection.length)} aria-label="Progreso de cifrado" />
              <p role="status">{phase || "Preparando acceso"} · {progress} de {selection.length} copias. Mantené la pestaña abierta.</p>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="tools wiz-footer">
        <button type="submit" className="primary" disabled={busy || (!upload && !download) || !name.trim() || (step > 1 && download && !selection.length)}>
          {step === 4 ? (demo ? "Simular acceso" : "Crear enlace") : "Continuar"}
        </button>
        {step > 1 && !busy && <button type="button" onClick={() => { warn(""); go(step === 3 && !download ? 1 : step - 1); }}>Atrás</button>}
        <button type="button" onClick={() => (busy ? controller.current?.abort() : finish())}>Cancelar</button>
      </div>
    </form>
  );
}
