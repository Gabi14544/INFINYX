import { unlockEnvelope } from "../../../core/crypto/envelope";
import type { Session, User } from "@supabase/supabase-js";
import { deriveKey, hexToBuffer } from "../../../core/crypto/vaultCrypto";
import { supabase } from "../../../shared/lib/supabase";

interface AuthState {
  user: User | null;
  session: Session | null;
  vaultKey: CryptoKey | null;
  isAwaitingOtp: boolean;
  otpEmail: string | null;
  tempRegistrationPassword: string | null;
  registrationExpiresAt: number | null;
  authSuccessMessage: string | null;
  isLoading: boolean;
  error: string | null;
}
interface AuthActions {
  signUp: (email: string, password: string) => Promise<"existing" | void>;
  signIn: (email: string, password: string, factor?: string) => Promise<void>;
  verifySignUpOtp: (token: string) => Promise<boolean>;
  resendSignUpOtp: () => Promise<boolean>;
  cancelOtpFlow: () => void;
  signOut: () => Promise<void>;
  initSession: () => () => void;
  clearAuthSuccessMessage: () => void;
  clearError: () => void;
  lockVaultInMemory: (reason?: string) => void;
}
export type AuthStore = AuthState & AuthActions;
export const initial: AuthState = {
  user: null,
  session: null,
  vaultKey: null,
  isAwaitingOtp: false,
  otpEmail: null,
  tempRegistrationPassword: null,
  registrationExpiresAt: null,
  authSuccessMessage: null,
  isLoading: false,
  error: null,
};
// Supabase can return a masked user for an already confirmed email.
export function existingAccount(error: { code?: string; message: string } | null, user: User | null) {
  if (error) {
    return error.code === "user_already_exists" || error.code === "email_exists" || /^user already registered\.?$/i.test(error.message);
  }
  return Array.isArray(user?.identities) && user.identities.length === 0;
}
export function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : "No se pudo completar la autenticación.";
}
export async function deriveVaultKey(user: User, password: string): Promise<CryptoKey> {
  const userId = user.id;
  if (user.user_metadata?.infinyx_v3) return unlockEnvelope(user.user_metadata.infinyx_v3, password, user.id);
  const { data, error } = await supabase.from("profiles").select("vault_salt").eq("id", userId).single();
  if (error || !data) throw new Error("No se pudo cargar la configuración de cifrado. Comprueba las migraciones del backend.");
  return deriveKey(password, new Uint8Array(hexToBuffer(data.vault_salt)));
}
