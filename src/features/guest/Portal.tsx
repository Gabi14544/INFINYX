import { useCallback, useState, useEffect } from "react";
import { Download, UploadCloud } from "lucide-react";
import { AccessError, call, reason, remaining } from "../sharing/api";
import { download, refresh, upload, type Session } from "./transfers";
import { formatSize } from "../vault/utils/formatters";

export default function Portal({ initial, end }: { initial: Session; end: () => void }) {
  const [access, set] = useState(initial);
  const [message, say] = useState("");
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [stamp, tick] = useState(() => performance.now());
  const [job] = useState(() => new AbortController());
  const left = access.deadline - stamp;
  const { token, link } = access;
  const close = useCallback(() => {
    if (job.signal.aborted) return;
    job.abort();
    void call("exit", { link }, { token }).catch(() => {});
    end();
  }, [job, link, token, end]);
  const fail = useCallback(
    (e: unknown) => {
      if (e instanceof AccessError && e.status === 410) close();
      else if (!job.signal.aborted) warn(reason(e));
    },
    [close, job],
  );
  useEffect(() => {
    const controller = job;
    const timer = setInterval(() => {
      const now = performance.now();
      if (now >= access.deadline) close();
      else tick(now);
    }, 1000);
    const poll = setInterval(() => {
      if (!busy) void refresh(access, controller.signal).then(set).catch(fail);
    }, 15000);
    return () => {
      clearInterval(timer);
      clearInterval(poll);
    };
  }, [access, busy, job, close, fail]);
  useEffect(() => {
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      job.abort();
    };
  }, [close, job]);
  async function run(task: () => Promise<void>) {
    if (busy) return;
    wait(true);
    warn("");
    say("");
    try {
      await task();
    } catch (e) {
      fail(e);
    } finally {
      if (!job.signal.aborted) await refresh(access, job.signal).then(set).catch(fail);
      wait(false);
    }
  }
  function send(files: File[]) {
    if (!files.length || !access.recipient) return;
    void run(async () => {
      if (files.length > access.files || files.reduce((n, f) => n + f.size, 0) > access.bytes)
        throw Error("Superás el límite de este acceso.");
      let done = 0;
      for (const file of files) {
        await upload(access, file, job.signal);
        say("Entregas confirmadas · " + ++done + " de " + files.length);
      }
    });
  }
  return (
    <section className="panel flow">
      <div className="tools">
        <h1>Acceso temporal</h1>
        <strong className={left <= 300000 ? "soon" : "timer"}>
          Vence en {remaining(access.expires, Date.parse(access.expires) - left)}
        </strong>
      </div>
      {access.items.length > 0 && (
        <>
          <h2>Documentos compartidos</h2>
          {access.items.map((f) => (
            <article className="guest-file" key={f.id}>
              <div>
                <strong>{f.name}</strong>
                <p>
                  v{f.version} · {formatSize(f.size)}
                </p>
              </div>
              <button disabled={busy} onClick={() => void run(() => download(access, f, job.signal))}>
                <Download size={16} /> Descargar
              </button>
            </article>
          ))}
        </>
      )}
      {access.recipient && (
        <>
          <h2>Enviar documentos</h2>
          <label
            className="guest-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              send(Array.from(e.dataTransfer.files));
            }}
          >
            <UploadCloud size={32} /> Arrastrá o seleccioná archivos
            <input
              type="file"
              multiple
              disabled={busy || access.files <= 0 || access.bytes <= 0}
              onChange={(e) => {
                send(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
          <p>
            {access.files} archivos disponibles · {formatSize(access.bytes)} restantes · 50 MiB por archivo
          </p>
          <p>Los archivos se cifran antes del envío y quedan pendientes de revisión durante 7 días.</p>
        </>
      )}
      {busy && <p>Procesando transferencia…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button onClick={close}>Cerrar acceso</button>
    </section>
  );
}
