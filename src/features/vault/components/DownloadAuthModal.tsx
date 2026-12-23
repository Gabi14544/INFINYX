import Modal from "../../../shared/components/Modal";
import { AlertTriangle, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from "lucide-react";
import { useDownloadAuthModal, MIN_PASSWORD_LENGTH, type DownloadAuthModalProps } from "./useDownloadAuthModal";

export default function DownloadAuthModal(props: DownloadAuthModalProps) {
  const vm = useDownloadAuthModal(props);
  if (!vm) return null;
  const {
    onRequestSetup, mode, confirm, setConfirm, handleCreate, handleEnter, isCreate,
    close, title, password, setPassword, showPassword, setShowPassword, busy, error,
  } = vm;
  return (
    <Modal dismissBackdrop title={title} close={close} busy={busy} className="auth-overlay">
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-[18px] border border-[var(--edge)] bg-[var(--surface)] text-[var(--text)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--edge-soft)] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--green-edge)] bg-[var(--tint)] text-[var(--primary)]">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-semibold text-[var(--text)]">{title}</h3>
              <p className="text-xs text-[var(--soft)]">
                {isCreate
                  ? "Usa una contraseña diferente de la maestra: se verificará en el servidor"
                  : "La autorización se conserva en esta pestaña hasta bloquear, recargar o cerrar sesión"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label="Cerrar"
            className="rounded-full p-1.5 text-[var(--soft)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {mode === "loading" ? (
            <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-[var(--soft)]">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
              Consultando credenciales de autorización…
            </div>
          ) : mode === "missing" || mode === "configured" || mode === "error" ? (
            <div className="space-y-4">
              <p role={mode === "error" ? "alert" : "status"} className="text-sm">
                {mode === "missing"
                  ? "Usa el botón “Crear contraseña de descarga y eliminación” del panel antes de descargar o eliminar."
                  : mode === "configured"
                    ? "Tu contraseña ya está configurada. Se solicitará al autorizar la pestaña."
                    : error}
              </p>
              {mode === "missing" && (
                <button
                  type="button"
                  onClick={() => { close(); onRequestSetup?.(); }}
                  className="rounded-full bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--on-primary)]"
                >
                  Ir a crear contraseña
                </button>
              )}
              <button type="button" onClick={close} className="rounded-full border border-[var(--edge)] px-4 py-2.5 text-sm">
                Cerrar
              </button>
            </div>
          ) : (
            <form onSubmit={isCreate ? handleCreate : handleEnter} className="space-y-4">
              <p className="flex items-start gap-2.5 rounded-xl border border-[var(--edge)] bg-[var(--bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--soft)]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--primary)]" />
                {isCreate
                  ? "Crea una contraseña distinta de la maestra. Después se solicitará al autorizar la primera operación de esta pestaña."
                  : "Ingresa la contraseña creada para habilitar descargas y eliminaciones en esta pestaña."}
              </p>

              <div className="space-y-1.5">
                <label htmlFor="download-password" className="text-sm font-medium text-[var(--text)]">
                  {isCreate ? "Nueva contraseña de descarga y eliminación" : "Contraseña de descarga y eliminación"}
                </label>
                <div className="relative">
                  <input
                    id="download-password"
                    type={showPassword ? "text" : "password"}
                    required
                    maxLength={1024}
                    minLength={isCreate ? MIN_PASSWORD_LENGTH : 1}
                    autoComplete={isCreate ? "new-password" : "current-password"}
                    placeholder={isCreate ? `Mínimo ${MIN_PASSWORD_LENGTH} caracteres` : "Tu contraseña de descarga"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={busy}
                    autoFocus
                    className="w-full rounded-[10px] border border-[var(--edge)] bg-[var(--bg)] px-3.5 py-2.5 pr-11 text-sm text-[var(--text)] placeholder:text-[var(--soft)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--tint)] disabled:opacity-60"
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

              {isCreate && (
                <div className="space-y-1.5">
                  <label htmlFor="download-password-confirm" className="text-sm font-medium text-[var(--text)]">
                    Confirmar contraseña
                  </label>
                  <input
                    id="download-password-confirm"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    placeholder="Repite la contraseña"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={busy}
                    className="w-full rounded-[10px] border border-[var(--edge)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--soft)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--tint)] disabled:opacity-60"
                  />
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

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={close}
                  disabled={busy}
                  className="flex-1 rounded-full border border-[var(--edge)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || password.length === 0 || (isCreate && confirm.length === 0)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[var(--primary)] px-4 py-2.5 text-sm font-medium text-[var(--on-primary)] transition hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isCreate ? "Creando…" : "Verificando…"}
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" />
                      {isCreate ? "Crear contraseña" : "Autorizar pestaña"}
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
}
