import { createPortal } from "react-dom";
import { AlertTriangle, Eye, EyeOff, FileText, KeyRound, Loader2, Trash2, X } from "lucide-react";
import { useBulkDeleteModal, type BulkDeleteModalProps } from "./useBulkDeleteModal";

export default function BulkDeleteModal(props: BulkDeleteModalProps) {
  const vm = useBulkDeleteModal(props);
  if (!vm) return null;
  const {
    isDeleteAll, isEmptyTrash, onClose, hasAuthorizedSession, count, previewDocs,
    remainingCount, handleDelete, password, setPassword, showPassword, setShowPassword, busy, error,
  } = vm;
  const title = isEmptyTrash ? "Vaciar papelera" : isDeleteAll ? "Vaciar bóveda" : "Eliminar seleccionados";
  const subtitle = isEmptyTrash
    ? `Eliminación permanente solo de ${count} documento${count === 1 ? "" : "s"} en papelera`
    : isDeleteAll
      ? "Eliminación irreversible de toda la bóveda"
      : `Eliminación permanente de ${count} documento${count === 1 ? "" : "s"}`;
  const warningTitle = isEmptyTrash
    ? `¿Deseas vaciar la papelera eliminando estos ${count} documento${count === 1 ? "" : "s"}?`
    : isDeleteAll
      ? `¿Deseas vaciar la bóveda eliminando los ${count} documentos?`
      : `¿Deseas eliminar permanentemente los ${count} documentos seleccionados?`;
  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-delete-modal-title"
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
              <h3 id="bulk-delete-modal-title" className="text-lg font-semibold text-[var(--text)]">
                {title}
              </h3>
              <p className="text-xs text-[var(--soft)]">{subtitle}</p>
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
              <p className="font-semibold">{warningTitle}</p>
              <p className="mt-1 opacity-90">
                {isEmptyTrash
                  ? "Solo se eliminarán los archivos que están en la papelera. El resto de tu bóveda no se verá afectado."
                  : "Esta acción es destructiva e irreversible. Todos los archivos y versiones cifradas se eliminarán de forma permanente."}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--edge)] bg-[var(--bg)] p-3.5">
            <p className="mb-2 text-xs font-medium text-[var(--soft)]">Archivos afectados ({count}):</p>
            <ul className="space-y-1.5">
              {previewDocs.map((d) => (
                <li key={d.id} className="flex items-center gap-2 text-xs text-[var(--text)]">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--soft)]" />
                  <span className="truncate" title={d.name}>{d.name}</span>
                </li>
              ))}
              {remainingCount > 0 && (
                <li className="pt-1 text-xs font-semibold text-[var(--primary)]">+ {remainingCount} más</li>
              )}
            </ul>
          </div>

          {hasAuthorizedSession ? (
            <p role="status" className="text-sm text-[var(--primary)]">
              Autorización activa en esta pestaña. Confirma el borrado de los elementos indicados.
            </p>
          ) : (
            <div className="space-y-2 rounded-xl border border-[var(--edge)] bg-[var(--bg)] p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <KeyRound className="h-4 w-4 text-[var(--primary)]" />
                <span>Autorización obligatoria</span>
              </div>
              <p className="text-xs text-[var(--soft)]">
                Por seguridad, introduce tu Contraseña de Descarga para confirmar la eliminación:
              </p>
              <div className="relative mt-2">
                <input
                  id="bulk-delete-auth-password"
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
                  {isEmptyTrash ? "Vaciar papelera" : isDeleteAll ? "Vaciar bóveda" : `Eliminar (${count})`}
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
