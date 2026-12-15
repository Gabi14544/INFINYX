import { type ReactNode, useState } from "react";
import { CircleCheck, KeyRound, LogOut, Monitor, Plus, Smartphone } from "lucide-react";
import Usage from "./Usage";
import ChangeKeys from "./ChangeKeys";
import { supabase } from "../../shared/lib/supabase";
import { useAuthStore } from "../auth/stores/useAuthStore";

type Props = { configured: boolean; setupControls: ReactNode; notice: string | null };
export default function Security({ configured, setupControls, notice }: Props) {
  const [message, notify] = useState("");
  const [setup, enroll] = useState<{ secret: string; id: string }>();
  const [busy, wait] = useState(false);
  const user = useAuthStore((s) => s.user);
  const verified = user?.factors?.filter((f) => f.status === "verified" && f.factor_type === "totp") ?? [];
  async function run(task: () => Promise<string>) {
    wait(true);
    try {
      notify(await task());
    } catch {
      notify("No se pudo completar la operación. Revisa tu sesión e inténtalo otra vez.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="security-grid">
      <section className="panel" aria-labelledby="password-heading">
        <header>
          <span className="stamp aqua">
            <KeyRound />
          </span>
          <h2 id="password-heading">Contraseña de descarga</h2>
          {configured && (
            <span className="security-state ready">
              <CircleCheck size={14} />
              Configurada
            </span>
          )}
        </header>
        <p>Usa una contraseña independiente para descargar o eliminar documentos de tu bóveda.</p>
        <div className="password-options">
          <ChangeKeys mode="master" />
          {configured ? <ChangeKeys mode="secondary" /> : setupControls}
        </div>
        {notice && <p role="status">{notice}</p>}
      </section>
      <section className="panel" aria-labelledby="factor-heading">
        <header>
          <span className="stamp violet">
            <Smartphone />
          </span>
          <h2 id="factor-heading">Segundo factor TOTP</h2>
          {verified.length ? (
            <span className="security-state ready">
              <CircleCheck size={14} />
              Activo
            </span>
          ) : (
            <span className="security-state">{setup ? "Por verificar" : "Sin activar"}</span>
          )}
        </header>
        {!setup && (
          <p>
            {verified.length
              ? "El acceso a tu cuenta requiere un código de tu autenticador."
              : "Añade un código temporal de seis dígitos para verificar tu identidad al iniciar sesión."}
          </p>
        )}
        {!setup && !verified.length && (
          <button
            className="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { data, error } = await supabase.auth.mfa.enroll({
                  factorType: "totp",
                  friendlyName: "INFINYX " + Date.now(),
                });
                if (error) throw error;
                enroll({ id: data.id, secret: data.totp.secret });
                return "";
              })
            }
          >
            <Plus size={17} /> Añadir autenticador
          </button>
        )}
        {setup && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = String(new FormData(e.currentTarget).get("code"));
              void run(async () => {
                const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: setup.id, code });
                if (error) throw error;
                enroll(undefined);
                return "Segundo factor verificado.";
              });
            }}
          >
            <p>Introduce esta clave en tu autenticador y guarda una copia segura por si pierdes el dispositivo.</p>
            <code>{setup.secret}</code>
            <label>
              Código TOTP
              <input
                required
                pattern="[0-9]{6}"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6 dígitos"
              />
            </label>
            <button className="primary" disabled={busy}>
              Verificar
            </button>
          </form>
        )}
        {verified.map((f) => (
          <p className="factor-row" key={f.id}>
            <span>{f.friendly_name || "Autenticador"}</span>
            <button
              disabled={busy}
              onClick={() => {
                if (confirm("¿Retirar este factor de tu cuenta?"))
                  void run(async () => {
                    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
                    if (error) throw error;
                    await supabase.auth.refreshSession();
                    return "Factor retirado.";
                  });
              }}
            >
              Retirar
            </button>
          </p>
        ))}
      </section>
      <section className="panel session-card" aria-labelledby="session-heading">
        <header>
          <span className="stamp green">
            <Monitor />
          </span>
          <div>
            <h2 id="session-heading">Sesión actual</h2>
            <span>{user?.email}</span>
          </div>
          <button
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { error } = await supabase.auth.signOut({ scope: "others" });
                if (error) throw error;
                return "Se revocaron las demás sesiones. Los tokens emitidos siguen vigentes hasta caducar.";
              })
            }
          >
            <LogOut size={16} /> Cerrar otras sesiones
          </button>
        </header>
        <Usage />
      </section>
      <div className="security-message" role="status">
        {message}
      </div>
    </div>
  );
}
