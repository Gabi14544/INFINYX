import { it, vi, expect, beforeEach } from "vitest";
import type { User, Session } from "@supabase/supabase-js";
import { recover, rotateMaster, rotateSecondary } from "../src/features/security/rotate";
import { requireSeparatePassword } from "../src/features/vault/components/masterCheck";
import { useAuthStore } from "../src/features/auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../src/features/vault/stores/useDownloadAuthStore";
import { deriveKey, hexToBuffer } from "../src/core/crypto/vaultCrypto";
import { createEnvelope, randomSecret, unlockEnvelope, legacyBytes } from "../src/core/crypto/envelope";
const fake = vi.hoisted(() => ({
  updateUser: vi.fn(),
  getSession: vi.fn(),
  verifyOtp: vi.fn(),
  challenge: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("../src/shared/lib/supabase", () => ({
  supabase: {
    auth: { ...fake, mfa: { challengeAndVerify: fake.challenge } },
    functions: { invoke: fake.invoke },
    from: () => ({
      select: () => ({
        eq: () => ({
          abortSignal() { return this; },
          single: async () => ({ data: { vault_salt: "cc".repeat(32) } }),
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
  const vaultKey = await deriveKey(master, new Uint8Array(hexToBuffer(salt)));
  useAuthStore.setState({ user, session, vaultKey });
  useDownloadAuthStore.getState().reset();
  fake.getSession.mockResolvedValue({ data: { session } });
  fake.updateUser.mockImplementation(({ data }) => ({ data: { user: { ...user, user_metadata: data } } }));
});
it("keeps the original key but changes the primary credential and prevents reuse for download", async () => {
  await expect(requireSeparatePassword(master, user)).rejects.toThrow("distinta");
  await rotateMaster(master, next, randomSecret());
  const update = fake.updateUser.mock.calls[0]![0];
  expect(update.password).not.toBe(next);
  const env = update.data.infinyx_v3;
  expect((await unlockEnvelope(env, next, user.id)).extractable).toBe(false);
  useAuthStore.setState({ user: { ...user, user_metadata: update.data } });
  await expect(requireSeparatePassword(next, user)).rejects.toThrow("distinta");
  fake.invoke.mockResolvedValue({ data: { ok: true } });
  useDownloadAuthStore.getState().setDownloadSessionPassword("old secondary password");
  await rotateSecondary("old secondary password", "another download password");
  expect(useDownloadAuthStore.getState().downloadSessionPassword).toBeNull();
  expect(fake.invoke.mock.calls[0]![1].body.action).toBe("rotate");
});
it("rejects a different session or an incorrect current key before updating credentials", async () => {
  await expect(rotateMaster("wrong", next, randomSecret())).rejects.toThrow();
  fake.getSession.mockResolvedValue({ data: { session: { user: { id: "other" } } } });
  await expect(rotateMaster(master, next, randomSecret())).rejects.toThrow("Sesión");
  expect(fake.updateUser).not.toHaveBeenCalled();
});
it("checks OTP, TOTP and the code before allowing recovery", async () => {
  const code = randomSecret();
  const infinyx_v3 = await createEnvelope(await legacyBytes(master, salt), master, code, user.id);
  const enrolled = { ...user, user_metadata: { infinyx_v3 }, factors: [{ id: "id", status: "verified", factor_type: "totp" }] };
  fake.verifyOtp.mockResolvedValueOnce({ data: {}, error: new Error() }).mockResolvedValue({ data: { session, user: enrolled } });
  fake.challenge.mockResolvedValueOnce({ error: new Error() }).mockResolvedValue({ error: null });
  const attempt = (recoveryCode: string) => recover(user.email!, "123456", recoveryCode, "654321", next, randomSecret());
  await expect(attempt(code)).rejects.toThrow();
  await expect(attempt(code)).rejects.toThrow();
  await expect(attempt(randomSecret())).rejects.toThrow();
  expect(fake.updateUser).not.toHaveBeenCalled();
  await attempt(code);
  expect(fake.updateUser).toHaveBeenCalledTimes(1);
});

it("discards cached authorization if a rotation response is lost", async () => {
  useDownloadAuthStore.getState().setDownloadSessionPassword("old password");
  fake.invoke.mockRejectedValueOnce(new Error("Connection lost"));
  await expect(rotateSecondary("old password", next)).rejects.toThrow("Connection lost");
  expect(useDownloadAuthStore.getState().downloadSessionPassword).toBeNull();
  expect(fake.invoke).toHaveBeenCalledTimes(1);
});
