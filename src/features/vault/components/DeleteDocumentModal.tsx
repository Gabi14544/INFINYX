import { createPortal } from "react-dom";
import { AlertTriangle, Eye, EyeOff, FileText, KeyRound, Loader2, ShieldCheck, Trash2, X } from "lucide-react";
import { formatSize } from "../utils/formatters";
import { useDeleteDocumentModal, type DeleteDocumentModalProps } from "./useDeleteDocumentModal";

export default function DeleteDocumentModal(props: DeleteDocumentModalProps) {
  const vm = useDeleteDocumentModal(props);
  if (!vm) return null;
  const { doc, onClose, hasAuthorizedSession, handleDelete, password, setPassword, showPassword, setShowPassword, busy, error } = vm;
  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-document-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1d1b16]/40 p-4 backdrop-blur-sm"
      onClick={() => { if (!busy) onClose(); }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[18px] border border-[var(--edge)] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--edge-soft)] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--red-edge)] bg-[var(--red-bg)] text-[var(--red)]">
              <Trash2 className="h-5 w-5" />
            </span>
            <div>
              <h3 id="delete-document-modal-title" className="text-lg font-semibold text-[var(--text)]">
                Eliminar documento
              </h3>
              <p className="text-xs text-[var(--soft)]">Operación destructiva irreversible</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-[var(--soft)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleDelete} className="space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--red-edge)] bg-[var(--red-bg)] p-3.5 text-xs leading-relaxed text-[var(--red)]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">
                ¿Deseas eliminar permanentemente este documento y todas sus versiones?
              </p>
              <p className="mt-1 opacity-90">
                Esta acción es irreversible y eliminará el archivo tanto de la base de datos como del almacenamiento en la nube.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-[var(--edge)] bg-[var(--bg)] p-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--green-edge)] bg-[var(--tint)] text-[var(--primary)]">
              <FileText className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text)]" title={doc.name}>
                {doc.name}
              </p>
              <p className="text-xs text-[var(--soft)]">
                {doc.versionCount} versión{doc.versionCount === 1 ? "" : "es"} registrada{doc.versionCount === 1 ? "" : "s"}
                {doc.latestVersion ? ` · ${formatSize(doc.latestVersion.file_size)}` : ""}
              </p>
            </div>
          </div>

          {hasAuthorizedSession ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[var(--green-edge)] bg-[var(--green-bg)] p-3.5 text-xs text-[var(--green)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold text-[var(--text)]">Contraseña disponible en esta pestaña</p>
                <p className="mt-0.5">
                  La sesión ya cuenta con tu contraseña en memoria. El servidor volverá a verificarla al eliminar.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-[var(--edge)] bg-[var(--bg)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <KeyRound className="h-4 w-4 text-[var(--primary)]" />
                <span>Autorización requerida</span>
              </div>
              <p className="text-xs text-[var(--soft)]">
                Introduce la Contraseña de Descarga/Autorización de tu cuenta para autorizar la eliminación permanente:
              </p>
              <div className="relative mt-2">
                <input
                  id="delete-auth-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="Contraseña de autorización"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  autoFocus
                  className="w-full rounded-[10px] border border-[var(--edge)] bg-[var(--surface)] px-3.5 py-2.5 pr-11 text-sm text-[var(--text)] placeholder:text-[var(--soft)] outline-none transition focus:border-[var(--red)] focus:ring-2 focus:ring-[var(--red-bg)] disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  disabled={busy}
                  aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-[var(--soft)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-50"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--red-edge)] bg-[var(--red-bg)] px-3.5 py-3 text-sm text-[var(--red)]"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="flex-1 rounded-full border border-[var(--edge)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy || (!hasAuthorizedSession && password.length === 0)}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--red)] px-4 py-2.5 text-sm font-medium text-[#fffdf8] dark:text-[#15130f] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Eliminando…
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4" />
                  Eliminar documento
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
