import { useCallback, useState, useEffect, useRef } from "react";
import { Download, FileText, LogOut, ShieldCheck, UploadCloud } from "lucide-react";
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
  const totalMs = useRef(Math.max(1000, initial.deadline - performance.now()));
  const left = Math.max(0, access.deadline - stamp);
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
    const checkStatus = () => {
      if (!busy && !controller.signal.aborted) {
        void refresh(access, controller.signal).then(set).catch(fail);
      }
    };
    const timer = setInterval(() => {
      const now = performance.now();
      if (now >= access.deadline) close();
      else tick(now);
    }, 1000);
    // Polling cada 8 s + comprobación inmediata al volver a la pestaña.
    const poll = setInterval(checkStatus, 8000);
    const onVisible = () => {
      if (!document.hidden) checkStatus();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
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

  const twoCol = access.items.length > 0 && Boolean(access.recipient);

  return (
    <div className="portal-shell">
      <section className="panel portal-hero">
        <div className="portal-hero-row">
          <div>
            <small>ACCESO TEMPORAL · INVITADO VERIFICADO</small>
            <h1>Acceso temporal</h1>
            <p>Los archivos se descifran únicamente en tu navegador.</p>
          </div>
          <div className="portal-hero-right">
            <strong className={left <= 300000 ? "soon" : "timer"}>
              Vence en {remaining(access.expires, Date.parse(access.expires) - left)}
            </strong>
            <button type="button" className="danger-btn" onClick={close}>
              <LogOut size={15} aria-hidden="true" /> Cerrar acceso
            </button>
          </div>
        </div>
        <progress className="portal-time-bar" value={left} max={totalMs.current} aria-label="Tiempo restante" />
      </section>

      <div className={twoCol ? "portal-grid" : "portal-single"}>
        {access.items.length > 0 && (
          <section className="panel flow portal-card">
            <h2>Documentos compartidos ({access.items.length})</h2>
            <div className="portal-files ix-scroll">
              {access.items.map((f) => (
                <article className="guest-file" key={f.id}>
                  <div className="doc-name-wrap">
                    <span className="doc-file-icon" aria-hidden="true">
                      <FileText size={15} />
                    </span>
                    <div className="doc-title-col">
                      <strong className="doc-title" title={f.name}>
                        {f.name}
                      </strong>
                      <p>
                        v{f.version} · {formatSize(f.size)}
                      </p>
                    </div>
                  </div>
                  <div className="portal-file-actions">
                    <span className="pill active portal-verified">
                      <ShieldCheck size={13} aria-hidden="true" /> SHA-256
                    </span>
                    <button className="primary" disabled={busy} onClick={() => void run(() => download(access, f, job.signal))}>
                      <Download size={15} /> Descargar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {access.recipient && (
          <section className="panel flow portal-card">
            <h2>Enviar documentos</h2>
            <label
              className="guest-drop"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                send(Array.from(e.dataTransfer.files));
              }}
            >
              <UploadCloud size={32} />
              <strong>Arrastrá o seleccioná archivos</strong>
              <span>Hasta 50 MiB por archivo</span>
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
          </section>
        )}
      </div>

      {busy && <p className="portal-status">Procesando transferencia…</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </div>
  );
}
