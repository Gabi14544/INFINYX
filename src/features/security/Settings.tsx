import Usage from "./Usage";
import ChangeKeys from "./ChangeKeys";
import { useState, useEffect } from "react";
import { supabase } from "../../shared/lib/supabase";
import { useAuthStore } from "../auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../vault/stores/useDownloadAuthStore";
export default function Settings({ section }: { section: string }) {
  const [events, setEvents] = useState<{ action: string; created_at: string }[]>([]);
  const [message, notify] = useState("");
  const [setup, enroll] = useState<{ secret: string; id: string }>();
  const [busy, wait] = useState(false);
  const user = useAuthStore((s) => s.user);
  const verified = user?.factors?.filter((f) => f.status === "verified" && f.factor_type === "totp") ?? [];
  useEffect(() => {
    if (section === "Actividad")
      void supabase
        .from("audit_logs")
        .select("action,created_at")
        .order("created_at", { ascending: false })
        .limit(50)
        .then(({ data, error }) => {
          if (error) notify("No se pudo cargar la actividad.");
          else setEvents(data);
        });
  }, [section]);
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
    <div className="panel">
      {section === "Actividad" ? (
        <>
          <h2>Últimos 50 eventos del servidor</h2>
          {events.map((e, i) => (
            <p key={i}>
              {new Date(e.created_at).toLocaleString()} · {e.action}
            </p>
          ))}
          {!events.length && <p>Sin registros disponibles</p>}
        </>
      ) : section === "Ajustes" ? (
        <>
          <h2>Bloqueo por inactividad</h2>
          <label>
            Tiempo máximo
            <select
              defaultValue={localStorage.getItem("lockMinutes") ?? 10}
              onChange={(e) => {
                localStorage.setItem("lockMinutes", e.target.value);
                location.reload();
              }}
            >
              {[1, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n} min
                </option>
              ))}
            </select>
          </label>
          <p>Al cambiar el intervalo se bloqueará la bóveda.</p>
          <button
            onClick={() => {
              useDownloadAuthStore.getState().reset();
              notify("Autorización eliminada.");
            }}
          >
            Olvidar autorización de descarga
          </button>
        </>
      ) : (
        <>
          <ChangeKeys mode="master" />
          <ChangeKeys mode="secondary" />
          <h2>Sesión actual</h2>
          <Usage />
          <p>{user?.email}</p>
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
            Cerrar otras sesiones
          </button>
          <h2>Segundo factor TOTP</h2>
          <p>Guarda una copia segura del secreto del autenticador. Lo necesitarás si pierdes el dispositivo.</p>
          {!setup && !verified.length && (
            <button
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "INFINYX " + Date.now() });
                  if (error) throw error;
                  enroll({ id: data.id, secret: data.totp.secret });
                  return "Introduce la clave en tu autenticador y confirma el código.";
                })
              }
            >
              Añadir autenticador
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
              <code className="break-all">{setup.secret}</code>
              <input required pattern="[0-9]{6}" name="code" aria-label="Código TOTP" />
              <button disabled={busy}>Verificar</button>
            </form>
          )}
          {verified.map((f) => (
            <p key={f.id}>
              {f.friendly_name} · Activo{" "}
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
        </>
      )}
      <p role="status">{message}</p>
    </div>
  );
}
