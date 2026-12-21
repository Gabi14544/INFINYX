import { useAuthStore } from "../auth/stores/useAuthStore";
import { loadEnvelope } from "../auth/stores/authModel";
import { supabase } from "../../shared/lib/supabase";
import { createEnvelope, openEnvelope, legacyBytes, importVaultKey } from "../../core/crypto/envelope";
import { deriveAuthPassword, encryptBuffer, decryptBuffer } from "../../core/crypto/vaultCrypto";
import { assertNotBreached } from "../../core/crypto/pwnedCheck";
import { activeVault } from "../vault/stores/vaultSession";
import { vaultAccess } from "../../shared/lib/vaultAccess";
import { requireSeparatePassword } from "../vault/components/masterCheck";
import { useDownloadAuthStore } from "../vault/stores/useDownloadAuthStore";

async function ensureDistinctFromSecondary(candidate: string) {
  const result = await vaultAccess<{ ok: true; distinct: boolean }>("check-distinct", candidate);
  if (!result.distinct) throw Error("La contraseña maestra debe ser distinta de la contraseña de descarga.");
}

async function replaceCredentials(
  raw: ArrayBuffer,
  id: string,
  email: string,
  next: string,
  code: string,
  expectedRevision: number,
  check: () => void,
) {
  await assertNotBreached(next);
  const envelope = await createEnvelope(raw, next, code, id);
  const password = await deriveAuthPassword(email, next);
  const session = await supabase.auth.getSession();
  if (session.error || session.data.session?.user.id !== id) throw Error("Sesión inválida.");
  check();
  const saved = await supabase.rpc("save_vault_envelope", {
    p_expected_revision: expectedRevision,
    p_primary: envelope.primary,
    p_recovery: envelope.recovery,
  });
  if (saved.error || typeof saved.data !== "number") throw Error("No se pudo guardar el envoltorio de claves.");
  const { data, error } = await supabase.auth.updateUser({ password, data: { infinyx_v3: null } });
  if (error || data.user?.id !== id) throw Error("Cambio no confirmado.");
  await supabase.auth.signOut({ scope: "others" }).catch(() => {});
}

export async function rotateMaster(current: string, next: string, recovery: string) {
  const { user, vaultKey, check } = activeVault();
  if (!user.email || !current || next === current) throw Error("Credenciales inválidas.");
  await ensureDistinctFromSecondary(next);
  check();
  const found = await loadEnvelope(user);
  let raw: ArrayBuffer;
  let expectedRevision = 0;
  if (found) {
    raw = await openEnvelope(found.envelope, current, user.id, "primary");
    expectedRevision = found.revision;
  } else {
    const { data, error } = await supabase.from("profiles").select("vault_salt").eq("id", user.id).single();
    if (error || !data) throw error ?? Error("Configuración de cifrado no disponible.");
    raw = await legacyBytes(current, data.vault_salt);
  }
  try {
    const ctx = { userId: user.id, documentId: "rotation-check", versionNumber: 1 };
    const probe = await encryptBuffer(new ArrayBuffer(16), vaultKey, ctx);
    await decryptBuffer(probe.cipherBuffer, await importVaultKey(raw), probe.iv, ctx);
    await replaceCredentials(raw, user.id, user.email, next, recovery, expectedRevision, check);
  } finally {
    new Uint8Array(raw).fill(0);
  }
}

export async function recover(email: string, token: string, code: string, totp: string, next: string, recovery: string) {
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error || !data.user?.email || !data.session) throw Error("Código inválido o expirado.");
  const user = data.user;
  try {
    const factor = user.factors?.find((f) => f.status === "verified" && f.factor_type === "totp");
    if (factor) {
      const result = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp });
      if (result.error) throw result.error;
    }
    const found = await loadEnvelope(user);
    if (!found) throw Error("No existe un envoltorio de recuperación para esta cuenta.");
    const raw = await openEnvelope(found.envelope, code, user.id, "recovery");
    try {
      await ensureDistinctFromSecondary(next);
      await replaceCredentials(raw, user.id, user.email!, next, recovery, found.revision, () => {});
    } finally {
      new Uint8Array(raw).fill(0);
    }
  } catch (cause) {
    // Never leave an authenticated session behind if TOTP or recovery verification fails.
    await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    throw cause;
  }
}

export async function rotateSecondary(current: string, next: string) {
  if (!current) throw Error("Introduce la contraseña de descarga actual.");
  if (next.length < 15 || next.length > 1024) throw Error("La nueva contraseña debe tener entre 15 y 1024 caracteres.");
  if (next === current) throw Error("Elige una contraseña distinta de la actual.");
  const { user, check } = activeVault();
  await assertNotBreached(next);
  check();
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
