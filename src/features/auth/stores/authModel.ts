import { type Envelope, unlockEnvelope } from "../../../core/crypto/envelope";
import type { Session, User } from "@supabase/supabase-js";
import { deriveKey, hexToBuffer } from "../../../core/crypto/vaultCrypto";
import { supabase } from "../../../shared/lib/supabase";

interface AuthState {
  user: User | null;
  session: Session | null;
  vaultKey: CryptoKey | null;
  isAwaitingOtp: boolean;
  otpEmail: string | null;
  authSuccessMessage: string | null;
  isLoading: boolean;
  error: string | null;
}
interface AuthActions {
  signUp: (email: string, password: string) => Promise<void>;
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
export interface LoadedEnvelope {
  envelope: Envelope;
  revision: number;
  fromMetadata: boolean;
}
export async function loadEnvelope(user: Pick<User, "id" | "user_metadata">): Promise<LoadedEnvelope | null> {
  try {
    const { data } = await supabase
      .from("vault_envelopes")
      .select("version,primary_wrap,recovery_wrap,revision")
      .eq("user_id", user.id)
      .single();
    if (data && typeof data.primary_wrap === "string" && typeof data.recovery_wrap === "string") {
      return {
        envelope: { version: 3, primary: data.primary_wrap, recovery: data.recovery_wrap },
        revision: typeof data.revision === "number" ? data.revision : 1,
        fromMetadata: false,
      };
    }
  } catch {
    /* fallback to legacy metadata or vault_salt */
  }
  const legacy = user.user_metadata?.infinyx_v3 as Envelope | undefined;
  if (legacy?.version === 3 && typeof legacy.primary === "string" && typeof legacy.recovery === "string") {
    return { envelope: legacy, revision: 0, fromMetadata: true };
  }
  return null;
}
export async function deriveVaultKey(user: User, password: string): Promise<CryptoKey> {
  const userId = user.id;
  const found = await loadEnvelope(user);
  if (found) {
    const key = await unlockEnvelope(found.envelope, password, userId);
    if (found.fromMetadata && typeof supabase.rpc === "function") {
      void Promise.resolve(
        supabase.rpc("save_vault_envelope", {
          p_expected_revision: 0,
          p_primary: found.envelope.primary,
          p_recovery: found.envelope.recovery,
        }),
      )
        .then((res) => {
          if (!res?.error && typeof supabase.auth.updateUser === "function") {
            void supabase.auth.updateUser({ data: { infinyx_v3: null } });
          }
        })
        .catch(() => {});
    }
    return key;
  }
  const { data, error } = await supabase.from("profiles").select("vault_salt").eq("id", userId).single();
  if (error || !data) throw new Error("No se pudo cargar la configuración de cifrado. Comprueba las migraciones del backend.");
  return deriveKey(password, new Uint8Array(hexToBuffer(data.vault_salt)));
}
