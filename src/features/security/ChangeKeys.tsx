import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { randomSecret } from "../../core/crypto/envelope";
import { supabase } from "../../shared/lib/supabase";
import { rotateMaster, rotateSecondary, recover } from "./rotate";
import { useAuthStore } from "../auth/stores/useAuthStore";
import { downloadChangeError } from "./downloadChangeError";
export default function ChangeKeys({ mode }: { mode: "master" | "secondary" | "recover" }) {
  const [code, renew] = useState(randomSecret);
  const [busy, wait] = useState(false);
  const [status, notify] = useState("");
  const [error, report] = useState("");
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error || status) feedback.current?.scrollIntoView({ block: "nearest" });
  }, [error, status]);
  const [email, address] = useState("");
  const [sent, send] = useState(false);
  const forgot = mode === "recover",
    master = mode !== "secondary";
  if (master && import.meta.env.VITE_ENABLE_KEY_ROTATION !== "1") return null;
  return (
    <details className="panel">
      <summary>
        {forgot
          ? "Usar clave de recuperación"
          : master
            ? "Cambiar maestra y renovar recuperación"
            : "Cambiar contraseña de descarga"}
        {!forgot && <ChevronDown size={16} />}
      </summary>
      <form
        noValidate={!master}
        aria-busy={busy}
        onInput={() => {
          report("");
          notify("");
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          report("");
          notify("");
          const form = e.currentTarget;
          const fields = new FormData(form);
          const field = (k: string) => String(fields.get(k) ?? "");
          wait(true);
          try {
            if (forgot && !sent) {
              const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
              if (error) throw error;
              send(true);
              notify("Revisa tu correo.");
              return;
            }
            if (field("next") !== field("confirm")) {
              report("La confirmación no coincide con la nueva contraseña.");
              return;
            }
            if (forgot) await recover(email, field("otp"), field("current"), field("totp"), field("next"), code);
            else if (master) await rotateMaster(field("current"), field("next"), code);
            else await rotateSecondary(field("current"), field("next"));
            form.reset();
            if (master) {
              await useAuthStore.getState().signOut();
              renew(randomSecret());
              send(false);
            }
            notify(master ? "Cambio confirmado. Vuelve a iniciar sesión." : "Contraseña adicional actualizada.");
          } catch (cause) {
            report(
              master
                ? "Operación sin confirmar. Revisa tus credenciales y conserva ambas claves hasta comprobar el acceso."
                : downloadChangeError(cause),
            );
          } finally {
            wait(false);
          }
        }}
      >
        {forgot && (
          <label>
            Correo de recuperación
            <input type="email" required readOnly={sent} value={email} onChange={(e) => address(e.target.value.trim())} />
          </label>
        )}
        {(!forgot || sent) && (
          <>
            {forgot && (
              <>
                <label>
                  Código del correo
                  <input name="otp" required />
                </label>
                <label>
                  TOTP si está activo
                  <input name="totp" />
                </label>
              </>
            )}
            {!master && (
              <p>Usa entre 15 y 1024 caracteres. La nueva contraseña debe ser distinta de la actual y de la maestra.</p>
            )}
            <label>
              {forgot ? "Clave de recuperación actual" : "Contraseña actual"}
              <input type="password" name="current" required readOnly={busy} autoComplete="off" />
            </label>
            <label>
              Nueva contraseña
              <input
                type="password"
                name="next"
                readOnly={busy}
                minLength={15}
                maxLength={1024}
                required
                autoComplete="new-password"
              />
            </label>
            <label>
              Confirma la nueva contraseña
              <input type="password" name="confirm" readOnly={busy} required autoComplete="new-password" />
            </label>
            {master && (
              <>
                <p>
                  Guarda el nuevo código fuera de este equipo antes de continuar. Este cambio re-envuelve la clave de la bóveda y cierra
                  otras sesiones, pero no recifra blobs históricos ante un compromiso previo. No uses tu contraseña de descarga.
                </p>
                <code className="break-all">{code}</code>
                <label>
                  <input type="checkbox" required />
                  He guardado el nuevo código.
                </label>
              </>
            )}
          </>
        )}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? "Procesando…" : forgot && !sent ? "Solicitar código por correo" : "Confirmar cambio"}
        </button>
        <div ref={feedback} className="key-feedback">
          {error && <p role="alert">{error}</p>}
          {status && <p role="status">{status}</p>}
          {!master && status && <span>Usa la nueva contraseña en la próxima descarga o eliminación.</span>}
        </div>
      </form>
    </details>
  );
}
