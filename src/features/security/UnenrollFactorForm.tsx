import { useState } from "react";
import { decryptBuffer, deriveKey, encryptBuffer, hexToBuffer } from "../../core/crypto/vaultCrypto";
import { importVaultKey, openEnvelope } from "../../core/crypto/envelope";
import { supabase } from "../../shared/lib/supabase";
import { loadEnvelope } from "../auth/stores/authModel";
import { activeVault } from "../vault/stores/vaultSession";

async function verifyMasterPassword(password: string) {
  const { user, vaultKey, check } = activeVault();
  const found = await loadEnvelope(user);
  let candidate: CryptoKey;
  if (found) {
    const raw = await openEnvelope(found.envelope, password, user.id, "primary");
    try {
      candidate = await importVaultKey(raw);
    } finally {
      new Uint8Array(raw).fill(0);
    }
  } else {
    const { data, error } = await supabase.from("profiles").select("vault_salt").eq("id", user.id).single();
    if (error || !data) throw Error("No se pudo verificar la contraseña maestra.");
    candidate = await deriveKey(password, new Uint8Array(hexToBuffer(data.vault_salt)));
  }
  check();
  const ctx = { userId: user.id, documentId: "mfa-unenroll-check", versionNumber: 1 };
  const probe = await encryptBuffer(crypto.getRandomValues(new Uint8Array(16)).buffer, vaultKey, ctx);
  await decryptBuffer(probe.cipherBuffer, candidate, probe.iv, ctx);
}

interface Props {
  factorId: string;
  label: string;
  busy: boolean;
  run: (task: () => Promise<string>) => Promise<void>;
}

export default function UnenrollFactorForm({ factorId, label, busy, run }: Props) {
  const [open, setOpen] = useState(false);
  const [master, setMaster] = useState("");
  const [code, setCode] = useState("");
  return (
    <div className="factor-row">
      <span>{label}</span>
      {!open ? (
        <button type="button" disabled={busy} onClick={() => setOpen(true)}>
          Retirar
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const currentMaster = master;
            const currentCode = code;
            setMaster("");
            setCode("");
            void run(async () => {
              await verifyMasterPassword(currentMaster);
              const challenge = await supabase.auth.mfa.challengeAndVerify({ factorId, code: currentCode });
              if (challenge.error) throw challenge.error;
              const { error } = await supabase.auth.mfa.unenroll({ factorId });
              if (error) throw error;
              await supabase.auth.refreshSession();
              setOpen(false);
              return "Factor retirado.";
            });
          }}
        >
          <p>Para retirar el autenticador confirma tu contraseña maestra y un código TOTP vigente.</p>
          <label>
            Contraseña maestra
            <input
              type="password"
              required
              autoComplete="current-password"
              value={master}
              onChange={(e) => setMaster(e.target.value)}
            />
          </label>
          <label>
            Código TOTP actual
            <input
              required
              pattern="[0-9]{6}"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </label>
          <div>
            <button type="submit" disabled={busy}>
              Confirmar retiro
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setMaster("");
                setCode("");
                setOpen(false);
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
