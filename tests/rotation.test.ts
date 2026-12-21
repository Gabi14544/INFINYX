import { it, vi, expect, beforeEach } from "vitest";
import type { User, Session } from "@supabase/supabase-js";
import { recover, rotateMaster, rotateSecondary } from "../src/features/security/rotate";
import { requireSeparatePassword } from "../src/features/vault/components/masterCheck";
import { useAuthStore } from "../src/features/auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../src/features/vault/stores/useDownloadAuthStore";
import { deriveKey, hexToBuffer } from "../src/core/crypto/vaultCrypto";
import { createEnvelope, randomSecret, unlockEnvelope, legacyBytes, type Envelope } from "../src/core/crypto/envelope";

const fake = vi.hoisted(() => ({
  updateUser: vi.fn(),
  getSession: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  challenge: vi.fn(),
  invoke: vi.fn(),
  rpc: vi.fn(),
  envelopeRow: null as { version: 3; primary_wrap: string; recovery_wrap: string; revision: number } | null,
}));
vi.mock("../src/core/crypto/pwnedCheck", () => ({ assertNotBreached: vi.fn(async () => {}) }));
vi.mock("../src/shared/lib/supabase", () => ({
  supabase: {
    auth: { ...fake, mfa: { challengeAndVerify: fake.challenge } },
    functions: { invoke: fake.invoke },
    rpc: fake.rpc,
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          abortSignal() {
            return this;
          },
          single: async () =>
            table === "vault_envelopes"
              ? fake.envelopeRow
                ? { data: fake.envelopeRow, error: null }
                : { data: null, error: { code: "PGRST116" } }
              : { data: { vault_salt: "cc".repeat(32) }, error: null },
        }),
      }),
    }),
  },
}));
const master = "test original passphrase";
const next = "new test passphrase";
const salt = "cc".repeat(32);
const user = { id: "user", email: "person@example.test", user_metadata: {} } as User;
const session = { user } as Session;
beforeEach(async () => {
  vi.resetAllMocks();
  fake.envelopeRow = null;
  const vaultKey = await deriveKey(master, new Uint8Array(hexToBuffer(salt)));
  useAuthStore.setState({ user, session, vaultKey });
  useDownloadAuthStore.getState().reset();
  fake.getSession.mockResolvedValue({ data: { session } });
  fake.signOut.mockResolvedValue({ error: null });
  fake.updateUser.mockResolvedValue({ data: { user } });
  fake.rpc.mockImplementation(async (_fn, args) => {
    fake.envelopeRow = {
      version: 3,
      primary_wrap: args.p_primary,
      recovery_wrap: args.p_recovery,
      revision: (args.p_expected_revision ?? 0) + 1,
    };
    return { data: fake.envelopeRow.revision, error: null };
  });
  fake.invoke.mockImplementation(async (_fn, { body }) => {
    if (body.action === "check-distinct") return { data: { ok: true, distinct: true }, error: null };
    return { data: { ok: true }, error: null };
  });
});

it("stores envelope in vault_envelopes, clears user_metadata, revokes other sessions and prevents reuse", async () => {
  await expect(requireSeparatePassword(master, user)).rejects.toThrow("distinta");
  await rotateMaster(master, next, randomSecret());
  const update = fake.updateUser.mock.calls[0]![0];
  expect(update.password).not.toBe(next);
  expect(update.data.infinyx_v3).toBeNull();
  expect(fake.signOut).toHaveBeenCalledWith({ scope: "others" });
  const env: Envelope = {
    version: 3,
    primary: fake.envelopeRow!.primary_wrap,
    recovery: fake.envelopeRow!.recovery_wrap,
  };
  expect((await unlockEnvelope(env, next, user.id)).extractable).toBe(false);
  await expect(requireSeparatePassword(next, user)).rejects.toThrow("distinta");
  useDownloadAuthStore.getState().setDownloadAuthToken("a".repeat(64));
  await rotateSecondary("old secondary password", "another download password");
  expect(useDownloadAuthStore.getState().downloadAuthToken).toBeNull();
  expect(fake.invoke.mock.calls.at(-1)![1].body.action).toBe("rotate");
});

it("rejects master matching secondary via server check even without RAM cache", async () => {
  fake.invoke.mockResolvedValueOnce({ data: { ok: true, distinct: false }, error: null });
  await expect(rotateMaster(master, next, randomSecret())).rejects.toThrow("distinta");
  expect(fake.updateUser).not.toHaveBeenCalled();
});

it("rejects a different session or an incorrect current key before updating credentials", async () => {
  await expect(rotateMaster("wrong", next, randomSecret())).rejects.toThrow();
  fake.getSession.mockResolvedValue({ data: { session: { user: { id: "other" } } } });
  await expect(rotateMaster(master, next, randomSecret())).rejects.toThrow("Sesión");
  expect(fake.updateUser).not.toHaveBeenCalled();
});

it("checks OTP, TOTP and recovery code and signs out locally on any recovery failure", async () => {
  const code = randomSecret();
  const env = await createEnvelope(await legacyBytes(master, salt), master, code, user.id);
  fake.envelopeRow = { version: 3, primary_wrap: env.primary, recovery_wrap: env.recovery, revision: 1 };
  const enrolled = { ...user, factors: [{ id: "id", status: "verified", factor_type: "totp" }] };
  fake.verifyOtp.mockResolvedValueOnce({ data: {}, error: new Error() }).mockResolvedValue({ data: { session, user: enrolled } });
  fake.challenge.mockResolvedValueOnce({ error: new Error() }).mockResolvedValue({ error: null });
  const attempt = (recoveryCode: string) => recover(user.email!, "123456", recoveryCode, "654321", next, randomSecret());
  await expect(attempt(code)).rejects.toThrow();
  await expect(attempt(code)).rejects.toThrow();
  expect(fake.signOut).toHaveBeenCalledWith({ scope: "local" });
  await expect(attempt(randomSecret())).rejects.toThrow();
  expect(fake.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(fake.updateUser).not.toHaveBeenCalled();
  await attempt(code);
  expect(fake.updateUser).toHaveBeenCalledTimes(1);
  expect(fake.signOut).toHaveBeenCalledWith({ scope: "others" });
});

it("discards cached authorization token if a rotation response is lost", async () => {
  useDownloadAuthStore.getState().setDownloadAuthToken("b".repeat(64));
  fake.invoke.mockRejectedValueOnce(new Error("Connection lost"));
  await expect(rotateSecondary("old password", next)).rejects.toThrow("Connection lost");
  expect(useDownloadAuthStore.getState().downloadAuthToken).toBeNull();
  expect(fake.invoke).toHaveBeenCalledTimes(1);
});
