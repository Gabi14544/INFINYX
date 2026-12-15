import { AlertTriangle, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from "lucide-react";

import { useDownloadAuthModal, MIN_PASSWORD_LENGTH, type DownloadAuthModalProps } from "./useDownloadAuthModal";
export default function DownloadAuthModal(props: DownloadAuthModalProps) {
  const vm = useDownloadAuthModal(props);
  if (!vm) return null;
  const {
    onRequestSetup,
    mode,
    confirm,
    setConfirm,
    handleCreate,
    handleEnter,
    isCreate,
    close,
    title,
    password,
    setPassword,
    showPassword,
    setShowPassword,
    busy,
    error,
  } = vm;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs dark:bg-black/80"
      onClick={() => {
        if (!busy) close();
      }}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl ring-1 ring-sky-500/10 transition-colors dark:border-[#1E293B] dark:bg-[#0D111A] dark:text-[#F8FAFC] dark:shadow-black/80 dark:ring-[#38BDF8]/15"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-[#1E293B]">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-[#0284C7] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8]">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-semibold text-slate-900 dark:text-[#F8FAFC]">{title}</h3>
              <p className="text-xs text-slate-500 dark:text-[#94A3B8]">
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
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#94A3B8] dark:hover:bg-[#111827] dark:hover:text-[#F8FAFC]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-6 py-5">
          {mode === "loading" ? (
            <div className="flex items-center justify-center gap-2.5 py-8 text-sm text-slate-500 dark:text-[#94A3B8]">
              <Loader2 className="h-5 w-5 animate-spin text-[#0284C7] dark:text-[#38BDF8]" />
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
                  onClick={() => {
                    close();
                    onRequestSetup?.();
                  }}
                  className="rounded-lg bg-sky-600 p-3 text-sm font-semibold text-white"
                >
                  Ir a crear contraseña
                </button>
              )}
              <button type="button" onClick={close} className="rounded-lg border p-3 text-sm">
                Cerrar
              </button>
            </div>
          ) : (
            <form onSubmit={isCreate ? handleCreate : handleEnter} className="space-y-4">
              <p className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600 dark:border-[#1E293B] dark:bg-[#07090E] dark:text-[#94A3B8]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
                {isCreate
                  ? "Crea una contraseña distinta de la maestra. Después se solicitará al autorizar la primera operación de esta pestaña."
                  : "Ingresa la contraseña creada para habilitar descargas y eliminaciones en esta pestaña."}
              </p>

              <div className="space-y-1.5">
                <label htmlFor="download-password" className="text-sm font-medium text-slate-700 dark:text-[#F8FAFC]">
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
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 pr-11 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#07090E] dark:text-[#F8FAFC] dark:placeholder:text-slate-600 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    disabled={busy}
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700 disabled:opacity-50 dark:text-[#94A3B8] dark:hover:bg-[#111827] dark:hover:text-[#BAE6FD]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {isCreate && (
                <div className="space-y-1.5">
                  <label htmlFor="download-password-confirm" className="text-sm font-medium text-slate-700 dark:text-[#F8FAFC]">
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
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 disabled:opacity-60 dark:border-[#1E293B] dark:bg-[#07090E] dark:text-[#F8FAFC] dark:placeholder:text-slate-600 dark:focus:border-[#38BDF8] dark:focus:ring-[#38BDF8]/20"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-50 px-3.5 py-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500 dark:text-red-400" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={close}
                  disabled={busy}
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-200 dark:border-[#1E293B] dark:bg-[#111827] dark:text-[#F8FAFC] dark:hover:border-[#38BDF8]/40 dark:hover:text-[#BAE6FD] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy || password.length === 0 || (isCreate && confirm.length === 0)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#0284C7] via-[#0EA5E9] to-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#07090E]"
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-white dark:text-[#07090E]" />
                      {isCreate ? "Creando…" : "Verificando…"}
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4 text-white dark:text-[#07090E]" />
                      {isCreate ? "Crear contraseña" : "Autorizar pestaña"}
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
