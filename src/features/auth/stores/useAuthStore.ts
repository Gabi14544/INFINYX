import { create } from "zustand";
import { deriveAuthPassword } from "../../../core/crypto/vaultCrypto";
import { assertNotBreached } from "../../../core/crypto/pwnedCheck";
import { clearSensitiveState } from "../../../shared/lib/sensitiveState";
import { supabase } from "../../../shared/lib/supabase";
import { vaultAccess } from "../../../shared/lib/vaultAccess";
import { useDownloadAuthStore } from "../../vault/stores/useDownloadAuthStore";
import { type AuthStore, initial, errorMessage, deriveVaultKey, existingAccount } from "./authModel";
export type { AuthStore } from "./authModel";
let operation = 0;
let subscription: { unsubscribe: () => void } | null = null;
const NEUTRAL_SIGNUP_NOTICE =
  "Si el correo es elegible, recibirás un código de confirmación. Si ya tienes una cuenta activa, inicia sesión.";

export const useAuthStore = create<AuthStore>()((set, get) => ({
  ...initial,
  signUp: async (email, password) => {
    const current = ++operation;
    clearSensitiveState();
    set({ ...initial, isLoading: true });
    try {
      if (password.length < 15 || password.length > 1024) throw new Error("Usa una contraseña de entre 15 y 1024 caracteres.");
      await assertNotBreached(password);
      if (current !== operation) return;
      const normalized = email.trim().toLowerCase();
      const authPassword = await deriveAuthPassword(normalized, password);
      if (current !== operation) return;
      const { data, error } = await supabase.auth.signUp({ email: normalized, password: authPassword });
      if (current !== operation) return;
      // Anti-enumeration: respond identically whether the address already exists or requires OTP.
      if (!data?.session && existingAccount(error, data?.user)) {
        set({ ...initial, isAwaitingOtp: true, otpEmail: normalized, authSuccessMessage: NEUTRAL_SIGNUP_NOTICE });
        return;
      }
      if (error) throw error;
      if (!data.user) throw new Error("No se pudo crear la cuenta.");
      if (!data.session) {
        set({ ...initial, isAwaitingOtp: true, otpEmail: normalized, authSuccessMessage: NEUTRAL_SIGNUP_NOTICE });
        return;
      }
      const vaultKey = await deriveVaultKey(data.user, password);
      if (current === operation) set({ ...initial, user: data.user, session: data.session, vaultKey });
    } catch (cause) {
      if (current === operation) set({ ...initial, error: errorMessage(cause) });
    }
  },
  signIn: async (email, password, otp) => {
    const current = ++operation;
    clearSensitiveState();
    set({ ...initial, isLoading: true });
    try {
      if (!password || password.length > 1024) throw new Error("Contraseña inválida.");
      const normalized = email.trim().toLowerCase();
      const authPassword = await deriveAuthPassword(normalized, password);
      if (current !== operation) return;
      // Never retry with the original passphrase, including on transient Auth failures.
      const { data, error } = await supabase.auth.signInWithPassword({ email: normalized, password: authPassword });
      if (current !== operation) return;
      if (error) throw error;
      if (!data.user || !data.session) throw new Error("No se recibió una sesión válida.");
      const factor = data.user.factors?.find((f) => f.factor_type === "totp" && f.status === "verified");
      if (factor) {
        if (!otp) throw Error("Introduce el código de tu autenticador.");
        const res = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: otp });
        if (res.error) throw Error("Código TOTP inválido.");
        data.session = res.data;
      }
      if (current !== operation) return;
      const vaultKey = await deriveVaultKey(data.user, password);
      if (current === operation) set({ ...initial, user: data.user, session: data.session, vaultKey });
    } catch (cause) {
      if (current === operation) set({ ...initial, error: errorMessage(cause) });
    }
  },
  verifySignUpOtp: async (token) => {
    const { otpEmail } = get();
    if (!otpEmail || !/^\d{6,8}$/.test(token.trim())) {
      set({ error: "Introduce el código de confirmación recibido por email." });
      return false;
    }
    const current = ++operation;
    set({ isLoading: true, error: null });
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: otpEmail,
        token: token.trim(),
        type: "signup",
      });
      if (current !== operation) return false;
      if (error || !data.user || !data.session) throw new Error("Código inválido o expirado.");
      set({
        ...initial,
        user: data.user,
        session: data.session,
        vaultKey: null,
        authSuccessMessage: "Cuenta confirmada. Introduce tu contraseña para abrir la bóveda.",
      });
      return true;
    } catch (cause) {
      if (current === operation) set({ isLoading: false, error: errorMessage(cause) });
      return false;
    }
  },
  resendSignUpOtp: async () => {
    const email = get().otpEmail;
    if (!email) return false;
    const current = operation;
    try {
      const { error } = await supabase.auth.resend({ type: "signup", email });
      if (error) throw error;
      return current === operation;
    } catch (cause) {
      if (current === operation) set({ error: errorMessage(cause) });
      return false;
    }
  },
  cancelOtpFlow: () => {
    ++operation;
    set({ ...initial });
  },
  signOut: async () => {
    const current = ++operation;
    if (useDownloadAuthStore.getState().getValidToken() && typeof supabase.functions?.invoke === "function") {
      void vaultAccess("revoke-tokens").catch(() => {});
    }
    clearSensitiveState();
    set({ ...initial, isLoading: true });
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      if (current === operation) set({ ...initial });
    } catch {
      if (current === operation)
        set({
          ...initial,
          error: "La bóveda se bloqueó, pero no se pudo revocar la sesión remota. Reintenta el cierre de sesión.",
        });
    }
  },
  initSession: () => {
    subscription?.unsubscribe();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const previous = get().user?.id;
      if (event === "SIGNED_OUT" || (previous && previous !== session?.user.id)) {
        ++operation;
        clearSensitiveState();
        const preservedNotice = event === "SIGNED_OUT" && !previous ? get().authSuccessMessage : null;
        set({ ...initial, authSuccessMessage: preservedNotice, session, user: session?.user ?? null });
        return;
      }
      set({ session, user: session?.user ?? null });
    });
    const current = data.subscription;
    subscription = current;
    return () => {
      current.unsubscribe();
      if (subscription === current) subscription = null;
    };
  },
  clearAuthSuccessMessage: () => set({ authSuccessMessage: null }),
  clearError: () => set({ error: null }),
  lockVaultInMemory: (reason) => {
    ++operation;
    if (useDownloadAuthStore.getState().getValidToken() && typeof supabase.functions?.invoke === "function") {
      void vaultAccess("revoke-tokens").catch(() => {});
    }
    clearSensitiveState();
    set({
      ...initial,
      authSuccessMessage: reason ?? "La bóveda se bloqueó por inactividad. Introduce tu contraseña para continuar.",
    });
    void Promise.resolve(supabase.auth.signOut({ scope: "local" })).catch(() => {});
  },
}));
