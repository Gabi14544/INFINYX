import { useState } from "react";
import { vaultAccess } from "../../shared/lib/vaultAccess";
import { useDownloadAuthStore } from "../vault/stores/useDownloadAuthStore";
export default function Settings() {
  const [message, notify] = useState("");
  return (
    <div className="panel">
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
          void vaultAccess("revoke-tokens").catch(() => {});
          useDownloadAuthStore.getState().reset();
          notify("Autorización eliminada.");
        }}
      >
        Olvidar autorización de descarga
      </button>
      <p role="status">{message}</p>
    </div>
  );
}
