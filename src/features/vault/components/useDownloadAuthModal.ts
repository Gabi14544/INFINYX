import { requireSeparatePassword } from "./masterCheck";
import { assertNotBreached } from "../../../core/crypto/pwnedCheck";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { vaultAccess } from "../../../shared/lib/vaultAccess";
import { sensitiveGeneration } from "../../../shared/lib/sensitiveState";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../stores/useDownloadAuthStore";

export interface DownloadAuthModalProps {
  open: boolean;
  onClose: () => void;
  intent?: "create" | "authorize";
  onCreated?: () => void;
  onRequestSetup?: () => void;
  /** El servidor validó la contraseña, guardada temporalmente en RAM. */
  onAuthenticated?: () => void;
}

type ModalMode = "loading" | "create" | "enter" | "missing" | "configured" | "error";

export const MIN_PASSWORD_LENGTH = 15;

export function useDownloadAuthModal({
  open,
  onClose,
  onAuthenticated,
  intent = "authorize",
  onCreated,
  onRequestSetup,
}: DownloadAuthModalProps) {
  const user = useAuthStore((s) => s.user);
  const setDownloadAuthToken = useDownloadAuthStore((s) => s.setDownloadAuthToken);

  const [mode, setMode] = useState<ModalMode>("loading");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cada apertura: estado limpio + consulta del verificador existente.
  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    const resolveMode = async () => {
      setPassword("");
      setConfirm("");
      setShowPassword(false);
      setBusy(false);
      setError(null);
      setMode("loading");

      try {
        const activeUser = user ?? useAuthStore.getState().user ?? useAuthStore.getState().session?.user ?? null;
        if (!activeUser) {
          if (!cancelled) {
            setError("No hay un usuario autenticado en la sesión actual.");
            setMode("error");
          }
          return;
        }

        const { configured } = await vaultAccess<{ configured: boolean }>("status");
        if (cancelled) return;
        setMode(intent === "create" ? (configured ? "configured" : "create") : configured ? "enter" : "missing");
      } catch (cause) {
        if (cancelled) return;
        setError(
          cause instanceof Error && cause.message.length > 0
            ? cause.message
            : "No se pudo consultar el estado de la contraseña de descarga.",
        );
        // Ante un error de consulta se bloquea la configuración.
        setMode("error");
      }
    };

    void resolveMode();
    return () => {
      cancelled = true;
    };
  }, [open, user, intent]);

  if (!open) return null;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setError("La confirmación no coincide con la contraseña.");
      return;
    }

    const activeUser = user ?? useAuthStore.getState().user ?? useAuthStore.getState().session?.user ?? null;
    if (!activeUser) {
      setError("No hay un usuario autenticado en la sesión actual.");
      return;
    }

    setBusy(true);
    try {
      const generation = sensitiveGeneration();
      await assertNotBreached(password);
      if (generation !== sensitiveGeneration()) return;
      await requireSeparatePassword(password, activeUser);
      if (generation !== sensitiveGeneration()) return;
      await vaultAccess("setup", password);
      if (generation !== sensitiveGeneration()) return;
      // Setup never authorizes an operation implicitly. The first operation asks once.
      setPassword("");
      setConfirm("");
      onCreated?.();
    } catch (cause) {
      setError(cause instanceof Error && cause.message.length > 0 ? cause.message : "No se pudo crear la contraseña de descarga.");
    } finally {
      setBusy(false);
    }
  };

  const handleEnter = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length === 0) {
      setError("Introduce tu contraseña de descarga.");
      return;
    }

    const activeUser = user ?? useAuthStore.getState().user ?? useAuthStore.getState().session?.user ?? null;
    if (!activeUser) {
      setError("No hay un usuario autenticado en la sesión actual.");
      return;
    }

    setBusy(true);
    try {
      const generation = sensitiveGeneration();
      const verified = await vaultAccess<{ ok: true; authToken?: string; expiresAt?: string }>("verify", password);
      if (generation !== sensitiveGeneration()) return;
      if (typeof verified.authToken !== "string" || !verified.authToken) {
        throw new Error("Respuesta de autorización inválida.");
      }

      setDownloadAuthToken(verified.authToken, verified.expiresAt);
      setPassword("");
      setConfirm("");
      onAuthenticated?.();
    } catch (cause) {
      setError(cause instanceof Error && cause.message.length > 0 ? cause.message : "No se pudo verificar la contraseña de descarga.");
    } finally {
      setBusy(false);
    }
  };

  const isCreate = mode === "create";
  const close = () => {
    setPassword("");
    setConfirm("");
    setShowPassword(false);
    onClose();
  };
  const title =
    mode === "loading"
      ? "Verificando seguridad…"
      : mode === "create"
        ? "Crear contraseña de descarga y eliminación"
        : mode === "missing"
          ? "Primero crea tu contraseña"
          : mode === "configured"
            ? "Contraseña ya configurada"
            : mode === "error"
              ? "No se pudo consultar la configuración"
              : "Autorizar descarga y eliminación";

  return {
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
  };
}
