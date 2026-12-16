import { useCallback, useState } from "react";
import { KeyRound, LockKeyhole } from "lucide-react";
import { reason } from "../sharing/api";
import { enter, type Session } from "./transfers";
import Portal from "./Portal";

export default function GuestAccess({ fragment }: { fragment: string }) {
  const [session, start] = useState<Session>();
  const [closed, end] = useState(!fragment);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const finish = useCallback(() => {
    start(undefined);
    end(true);
  }, []);
  return (
    <main className="guest exchange">
      <div className="brand">
        <img width="39" height="32" src="/favicon.svg" alt="" />
        INFINYX
      </div>
      {closed ? (
        <section className="panel flow">
          <LockKeyhole />
          <h1>Acceso cerrado</h1>
          <p>Abrí un enlace vigente para volver a entrar.</p>
        </section>
      ) : session ? (
        <Portal initial={session} end={finish} />
      ) : (
        <form
          className="panel flow guest-login"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const code = String(new FormData(form).get("pin"));
            wait(true);
            warn("");
            form.reset();
            try {
              start(await enter(fragment, code));
            } catch (e) {
              warn(reason(e));
            } finally {
              wait(false);
            }
          }}
        >
          <KeyRound size={32} />
          <small>PERSONAL · ACCESO TEMPORAL</small>
          <h1>Ingresá el código</h1>
          <p>Usá los 8 dígitos que te envió el propietario. Nunca ingreses tu contraseña.</p>
          <label>
            Código de seguridad
            <input
              className="pin"
              type="password"
              name="pin"
              inputMode="numeric"
              pattern="[0-9]{8}"
              required
              maxLength={8}
              autoComplete="one-time-code"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Verificando…" : "Verificar acceso"}
          </button>
        </form>
      )}
    </main>
  );
}
