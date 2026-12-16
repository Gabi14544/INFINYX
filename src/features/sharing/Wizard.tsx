import { useState, useRef, useEffect } from "react";
import { Link2, ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import AccessReceipt from "./AccessReceipt";
import type { Version } from "../comparison/model";
import { formatSize } from "../vault/utils/formatters";
import type { Receipt } from "./prepare";
import { reason } from "./api";
import Picker from "./Picker";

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
    if (step < 4) {
      go(step === 1 && !download ? 3 : step + 1);
      return;
    }
    if (demo) {
      created({
        href: "Enlace simulado",
        code: "00000000",
        expires: new Date(new Date().getTime() + minutes * 60000).toISOString(),
      });
      return;
    }
    const password = String(new FormData(form).get("password") ?? "");
    form.reset();
    const job = new AbortController();
    controller.current = job;
    update(0);
    try {
      const { prepare } = await import("./prepare");
      created(
        await prepare(
          { name: name.trim(), selection, files: upload ? files : 0, bytes: upload ? limit * 1048576 : 0, minutes, revision },
          password,
          job.signal,
          update,
        ),
      );
    } catch (e) {
      warn(job.signal.aborted ? "Preparación cancelada." : reason(e));
    } finally {
      controller.current = null;
      update(null);
    }
  }
  return (
    <form
      className="panel flow wizard"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(e.currentTarget);
      }}
    >
      <div className="tools">
        <Link2 />
        <small>Crear acceso · Paso {step} de 4</small>
      </div>
      <progress value={step} max={4} aria-label="Paso" />
      {step === 1 && (
        <>
          <label>
            Nombre del acceso
            <input
              maxLength={100}
              required
              value={name}
              placeholder="Ej. Documentación para contador"
              onChange={(e) => title(e.target.value)}
            />
          </label>
          <h2>Permisos del invitado</h2>
          <label className="permission">
            <ArrowDownToLine /> Descargar documentos
            <input type="checkbox" checked={download} onChange={(e) => allowDownload(e.target.checked)} />
          </label>
          <label className="permission">
            <ArrowUpFromLine /> Subir archivos
            <input type="checkbox" checked={upload} onChange={(e) => allowUpload(e.target.checked)} />
          </label>
          <p>La persona invitada nunca podrá editar ni eliminar documentos.</p>
        </>
      )}
      {step === 2 && <Picker {...{ rows, selected, set }} />}
      {step === 3 && (
        <>
          <h2>Vigencia</h2>
          <div className="tools">
            {[5, 10, 20, 60].map((n) => (
              <button type="button" key={n} aria-pressed={n === minutes} onClick={() => time(n)}>
                {n} min
              </button>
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
        </>
      )}
      {step === 4 && (
        <>
          <h2>{name}</h2>
          <p>Duración de {minutes} min desde la activación · Accesos múltiples</p>
          {download && (
            <details>
              <summary>
                Descargar · {selection.length} versiones · {formatSize(size)} temporales
              </summary>
              {selection.map((v) => (
                <p key={v.id}>
                  {v.fileName} · v{v.number}
                </p>
              ))}
            </details>
          )}
          {upload && (
            <p>
              Subir hasta {files} archivos · {limit} MiB en total · 7 días de revisión por archivo
            </p>
          )}
          <p>Quien tenga el enlace y el código podrá usar estos permisos. No es posible recuperar las copias ya descargadas.</p>
          {!demo && (
            <label>
              Contraseña de descarga
              <input name="password" type="password" autoComplete="off" required disabled={busy} />
            </label>
          )}
          {busy && (
            <>
              <progress value={progress} max={Math.max(1, selection.length)} aria-label="Progreso de cifrado" />
              <p role="status">
                Preparando acceso · {progress} de {selection.length} copias. Mantené la pestaña abierta. Puede haber pausas de un minuto entre descargas.
              </p>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="tools">
        <button
          type="submit"
          className="primary"
          disabled={busy || (!upload && !download) || !name.trim() || (step > 1 && download && !selection.length)}
        >
          {step === 4 ? (demo ? "Simular acceso" : "Crear enlace") : "Continuar"}
        </button>
        {step > 1 && !busy && (
          <button
            type="button"
            onClick={() => {
              warn("");
              go(step === 3 && !download ? 1 : step - 1);
            }}
          >
            Atrás
          </button>
        )}
        <button type="button" onClick={() => (busy ? controller.current?.abort() : finish())}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
