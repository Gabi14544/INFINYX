import { ChevronDown, HardDrive, History } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "../../shared/lib/supabase";
import { formatSize } from "../vault/utils/formatters";
export default function Usage() {
  const [summary, set] = useState("Consultando almacenamiento…");
  const [sessions, list] = useState<string[]>();
  useEffect(() => {
    let current = true;
    async function load() {
      const [usage, profile, history] = await Promise.all([
        supabase.rpc("vault_usage", {}),
        supabase.from("profiles").select("quota_bytes").single(),
        supabase.rpc("vault_sessions", {}),
      ]);
      if (!current) return;
      if (usage.error || profile.error || history.error) {
        set("Resumen no disponible. Revisa la configuración de Supabase.");
        return;
      }
      const quota = profile.data.quota_bytes;
      set(
        formatSize(usage.data) +
          " ocupados" +
          (quota ? " · " + formatSize(Math.max(0, quota - usage.data)) + " disponibles" : " · Sin cuota individual"),
      );
      list(history.data.map((s) => s.started));
    }
    void load();
    return () => {
      current = false;
    };
  }, []);
  return (
    <div className="session-info">
      <div>
        <HardDrive size={18} />
        <span>{summary}</span>
      </div>
      {sessions && (
        <details>
          <summary>
            <History size={18} /> Sesiones registradas ({sessions.length}) <ChevronDown size={16} />
          </summary>
          <ul>
            {sessions.map((started, i) => (
              <li key={i}>
                Inicio ·{" "}
                <time dateTime={started}>
                  {new Date(started).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" })}
                </time>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
