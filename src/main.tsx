import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { readPublicConfig } from "./shared/lib/config";
import { useThemeStore } from "./shared/stores/useThemeStore";

useThemeStore.getState().initTheme();
async function start() {
  const mount = document.getElementById("root");
  if (!mount) return;
  const root = createRoot(mount);
  if (location.pathname.replace(/\/$/, "") === "/demo") {
    const { default: Demo } = await import("./features/demo/Demo");
    root.render(<Demo />);
    return;
  }
  try {
    const path = location.pathname.replace(/\/$/, "");
    if (path === "/compartir" || path === "/c") {
      // Una segunda invitación en la misma pestaña puede cambiar solo el fragmento.
      window.addEventListener("hashchange", () => location.reload(), { once: true });
      const fragment = location.hash.slice(1);
      history.replaceState(null, "", location.pathname);
      if (import.meta.env.VITE_ENABLE_SHARING !== "1") {
        root.render(<main className="panel">Este entorno no admite accesos temporales.</main>);
        return;
      }
      readPublicConfig(import.meta.env);
      const { default: GuestAccess } = await import("./features/guest/GuestAccess");
      root.render(<GuestAccess fragment={fragment} />);
      return;
    }
    readPublicConfig(import.meta.env);
    const { default: App } = await import("./App");
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    root.render(
      <main className="mx-auto max-w-xl p-8" role="alert">
        <h1 className="text-xl font-semibold">INFINYX necesita configuración</h1>
        <p className="mt-3">{error instanceof Error ? error.message : "No se pudo iniciar la aplicación."}</p>
        <a href="/demo">Explorar demo</a>
      </main>,
    );
  }
}
void start();
