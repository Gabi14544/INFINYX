import { useEffect } from "react";
import AuthCard from "./features/auth/components/AuthCard";
import VaultDashboard from "./features/vault/components/VaultDashboard";
import { useAuthStore } from "./features/auth/stores/useAuthStore";

/** Tiempo máximo de inactividad antes de purgar la clave en memoria (10 minutos). */
const INACTIVITY_TIMEOUT_MS = timeout();
function timeout() {
  try {
    const t = Number(localStorage.getItem("lockMinutes"));
    if ([1, 3, 5, 10].includes(t)) return t * 60000;
  } catch {}
  return 600000;
}

/**
 * App.tsx
 * ---------------------------------------------------------------------------
 * Flujo unificado con UN SOLO INICIO DE SESIÓN:
 * - Si no hay usuario, no hay sesión activa o la clave criptográfica de
 *   bóveda no reside en memoria RAM (vaultKey === null, p. ej. tras recargar F5),
 *   se renderiza única y exclusivamente la pantalla principal de
 *   autenticación (AuthCard) con sus dos pestañas ("Iniciar Sesión" y "Crear Cuenta").
 * - Al autenticar y derivar la clave en AuthCard, se accede directamente al
 *   Dashboard sin pantallas secundarias de desbloqueo.
 * ---------------------------------------------------------------------------
 */
export default function App() {
  const initSession = useAuthStore((s) => s.initSession);
  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);
  const vaultKey = useAuthStore((s) => s.vaultKey);

  useEffect(() => {
    const cleanup = initSession();
    return cleanup;
  }, [initSession]);

  useEffect(() => {
    if (!vaultKey) return;

    let timerId: ReturnType<typeof setTimeout>;
    let lastActivity = Date.now();

    const handleTimeout = () => {
      useAuthStore.getState().lockVaultInMemory();
    };

    const checkDeadline = () => {
      if (Date.now() - lastActivity >= INACTIVITY_TIMEOUT_MS) {
        handleTimeout();
        return false;
      }
      return true;
    };
    const resetTimer = () => {
      if (!checkDeadline()) return;
      lastActivity = Date.now();
      clearTimeout(timerId);
      timerId = setTimeout(handleTimeout, INACTIVITY_TIMEOUT_MS);
    };

    resetTimer();
    window.addEventListener("focus", checkDeadline);
    document.addEventListener("visibilitychange", checkDeadline);

    const events = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"] as const;
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }

    return () => {
      clearTimeout(timerId);
      window.removeEventListener("focus", checkDeadline);
      document.removeEventListener("visibilitychange", checkDeadline);
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer);
      }
    };
  }, [vaultKey]);

  // Si no hay usuario, no hay sesión o la clave no está en RAM (F5 / recarga),
  // se renderiza única y exclusivamente el componente principal de autenticación.
  if (!user || !session || !vaultKey) {
    return <AuthCard />;
  }

  return <VaultDashboard />;
}
