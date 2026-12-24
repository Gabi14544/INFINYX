import DropZone from "./DropZone";
import { AlertTriangle, Check, Cpu, FileUp, Loader2, ShieldCheck, X } from "lucide-react";
import { useFileUploadModal, type FileUploadModalProps } from "./useFileUploadModal";

export default function FileUploadModal(props: FileUploadModalProps) {
  const vm = useFileUploadModal(props);
  if (!vm) return null;
  const {
    vaultKey, vaultError, files, localError, preparing, finished, failed,
    progressPct, handleUpload, handleClose, statusLabel, busy, cancel,
  } = vm;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Proteger nuevo documento"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1b16]/40 p-4 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[18px] border border-[var(--edge)] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--edge-soft)] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--green-edge)] bg-[var(--tint)] text-[var(--primary)]">
              <FileUp className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-semibold text-[var(--text)]">Proteger documentos</h3>
              <p className="text-xs text-[var(--soft)]">Cifrado local antes de cualquier transmisión al servidor</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={busy}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-[var(--soft)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5">
          <DropZone {...vm} />
          {(localError || (failed && vaultError)) && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--red-edge)] bg-[var(--red-bg)] px-3.5 py-3 text-sm text-[var(--red)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{localError || (failed ? vaultError : null)}</span>
            </div>
          )}

          {(busy || finished || failed) && (
            <div className="space-y-2.5 rounded-xl border border-[var(--edge)] bg-[var(--bg)] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-[var(--text)]">
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" />}
                  {finished && <ShieldCheck className="h-4 w-4 text-[var(--primary)]" />}
                  {preparing ?? statusLabel}
                </span>
                <span className="font-mono font-semibold text-[var(--primary)]">
                  {finished ? "100%" : `${progressPct}%`}
                </span>
              </div>
              <progress
                max={100}
                value={failed ? 100 : finished ? 100 : progressPct}
                aria-label="Progreso de cifrado y subida"
                className={`upload-progress${failed ? " failed" : ""}`}
              />
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            {finished ? (
              <button
                type="button"
                onClick={handleClose}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--on-primary)] transition hover:bg-[var(--primary-hover)]"
              >
                <Check className="h-4 w-4" />
                Cerrar y ver en catálogo
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={busy ? cancel : handleClose}
                  className="flex-1 rounded-full border border-[var(--edge)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={files.length === 0 || busy || !vaultKey}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--on-primary)] transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {preparing ? "Preparando…" : "Protegiendo…"}
                    </>
                  ) : (
                    <>
                      <Cpu className="h-4 w-4" />
                      {files.length > 1 ? `Cifrar ${files.length} elementos` : "Cifrar y subir"}
                    </>
                  )}
                </button>
              </>
            )}
          </div>

          {!vaultKey && (
            <p className="text-center text-xs text-[var(--gold)]">
              La bóveda está bloqueada: debes iniciar sesión para subir documentos.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
