import { deriveKey, encryptBuffer, decryptBuffer, hexToBuffer } from "../../../core/crypto/vaultCrypto";
import { supabase } from "../../../shared/lib/supabase";
import { useAuthStore } from "../../auth/stores/useAuthStore";
import { loadEnvelope } from "../../auth/stores/authModel";
import { openEnvelope } from "../../../core/crypto/envelope";

export async function requireSeparatePassword(password: string, activeUser: { id: string; user_metadata?: Record<string, unknown> }) {
  const activeKey = useAuthStore.getState().vaultKey;
  if (!activeKey) throw new Error("La bóveda está bloqueada.");
  const stateUser = useAuthStore.getState().user;
  const found = await loadEnvelope({
    id: activeUser.id,
    user_metadata: stateUser?.user_metadata ?? activeUser.user_metadata ?? {},
  });
  if (found) {
    try {
      new Uint8Array(await openEnvelope(found.envelope, password, activeUser.id, "primary")).fill(0);
    } catch (e) {
      if (e instanceof DOMException && e.name === "OperationError") return;
      throw e;
    }
    throw Error("Elige una contraseña distinta de la maestra.");
  }
  const { data, error: profileError } = await supabase
    .from("profiles")
    .select("vault_salt")
    .eq("id", activeUser.id)
    .abortSignal(AbortSignal.timeout(12_000))
    .single();
  if (profileError || !data) throw new Error("No se pudo comprobar la configuración de la bóveda.");
  const candidateKey = await deriveKey(password, new Uint8Array(hexToBuffer(data.vault_salt)));
  const context = { userId: activeUser.id, documentId: crypto.randomUUID(), versionNumber: 1 };
  const probe = await encryptBuffer(crypto.getRandomValues(new Uint8Array(32)).buffer, activeKey, context);
  let reusesMaster = false;
  try {
    await decryptBuffer(probe.cipherBuffer, candidateKey, probe.iv, context);
    reusesMaster = true;
  } catch {
    /* Different key: desired. */
  }
  if (reusesMaster) throw new Error("La contraseña de descarga debe ser distinta de tu contraseña maestra.");
}
