import { useAuthStore } from "../auth/stores/useAuthStore";
import { supabase } from "../../shared/lib/supabase";
import { createEnvelope, openEnvelope, legacyBytes, importVaultKey } from "../../core/crypto/envelope";
import { deriveAuthPassword, encryptBuffer, decryptBuffer } from "../../core/crypto/vaultCrypto";
import { activeVault } from "../vault/stores/vaultSession";
import { vaultAccess } from "../../shared/lib/vaultAccess";
import { requireSeparatePassword } from "../vault/components/masterCheck";
import { useDownloadAuthStore } from "../vault/stores/useDownloadAuthStore";
async function replaceCredentials(raw: ArrayBuffer, id: string, email: string, next: string, code: string, check: () => void) {
  const envelope = await createEnvelope(raw, next, code, id);
  const password = await deriveAuthPassword(email, next);
  const session = await supabase.auth.getSession();
  if (session.error || session.data.session?.user.id !== id) throw Error("Sesión inválida.");
  check();
  const { data, error } = await supabase.auth.updateUser({ password, data: { infinyx_v3: envelope } });
  const saved = data.user?.user_metadata.infinyx_v3;
  if (error || data.user?.id !== id || saved?.primary !== envelope.primary || saved?.recovery !== envelope.recovery)
    throw Error("Cambio no confirmado.");
}
export async function rotateMaster(current: string, next: string, recovery: string) {
  const { user, vaultKey, check } = activeVault();
  if (!user.email || !current || next === current || next === useDownloadAuthStore.getState().downloadSessionPassword) throw Error();
  const { data, error } = await supabase.from("profiles").select("vault_salt").eq("id", user.id).single();
  if (error) throw error;
  const wrapped = user.user_metadata?.infinyx_v3;
  const raw = wrapped ? await openEnvelope(wrapped, current, user.id, "primary") : await legacyBytes(current, data.vault_salt);
  try {
    const ctx = { userId: user.id, documentId: "rotation-check", versionNumber: 1 };
    const probe = await encryptBuffer(new ArrayBuffer(16), vaultKey, ctx);
    await decryptBuffer(probe.cipherBuffer, await importVaultKey(raw), probe.iv, ctx);
    await replaceCredentials(raw, user.id, user.email, next, recovery, check);
  } finally {
    new Uint8Array(raw).fill(0);
  }
}
export async function recover(email: string, token: string, code: string, totp: string, next: string, recovery: string) {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user?.email || !data.session) throw Error();
  const user = data.user;
  const factor = user.factors?.find((f) => f.status === "verified" && f.factor_type === "totp");
  if (factor) {
    const result = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp });
    if (result.error) throw result.error;
  }
  const raw = await openEnvelope(user.user_metadata.infinyx_v3, code, user.id, "recovery");
  try {
    await replaceCredentials(raw, user.id, user.email!, next, recovery, () => {});
  } finally {
    new Uint8Array(raw).fill(0);
  }
}
export async function rotateSecondary(current: string, next: string) {
  if (!current) throw Error("Introduce la contraseña de descarga actual.");
  if (next.length < 15 || next.length > 1024) throw Error("La nueva contraseña debe tener entre 15 y 1024 caracteres.");
  if (next === current) throw Error("Elige una contraseña distinta de la actual.");
  const { user, check } = activeVault();
  await requireSeparatePassword(next, user);
  check();
  // A lost response may hide a committed change. Ask for authorization again in either case.
  try {
    await vaultAccess("rotate", current, { next });
    check();
  } finally {
    if (useAuthStore.getState().user?.id === user.id) useDownloadAuthStore.getState().reset();
  }
}
