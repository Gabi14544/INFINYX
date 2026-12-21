import { beforeEach, expect, it, vi } from "vitest";
import type { Session, User } from "@supabase/supabase-js";
import { useAuthStore } from "../src/features/auth/stores/useAuthStore";
import { useDownloadAuthStore } from "../src/features/vault/stores/useDownloadAuthStore";
const fake = vi.hoisted(() => ({
  signIn: vi.fn(),
  challenge: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  resend: vi.fn(),
  single: vi.fn(),
  assertNotBreached: vi.fn(),
  callback: null as null | ((event: string, session: unknown) => void),
}));
vi.mock("../src/core/crypto/pwnedCheck", () => ({
  assertNotBreached: fake.assertNotBreached,
}));
vi.mock("../src/shared/lib/supabase", () => ({
  supabase: {
    auth: {
      mfa: { challengeAndVerify: fake.challenge },
      signInWithPassword: fake.signIn,
      signUp: fake.signUp,
      signOut: fake.signOut,
      verifyOtp: fake.verifyOtp,
      resend: fake.resend,
      onAuthStateChange: (callback: typeof fake.callback) => {
        fake.callback = callback;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          single: table === "vault_envelopes" ? async () => ({ data: null, error: { code: "PGRST116" } }) : fake.single,
        }),
      }),
    }),
  },
}));
vi.mock("../src/core/crypto/vaultCrypto", async (original) => {
  const module = await original<typeof import("../src/core/crypto/vaultCrypto")>();
  return {
    ...module,
    deriveAuthPassword: vi.fn(async () => "derived-auth-fixture"),
    deriveKey: vi.fn(async () => ({ type: "secret" })),
  };
});
const user = { id: "alice", email: "alice@example.test" } as User;
const session = { user, access_token: "fixture" } as Session;
beforeEach(() => {
  vi.clearAllMocks();
  useAuthStore.getState().cancelOtpFlow();
  useAuthStore.setState({ session: null, user: null, vaultKey: null });
  fake.signOut.mockResolvedValue({ error: null });
  fake.assertNotBreached.mockResolvedValue(undefined);
  fake.single.mockResolvedValue({ data: { vault_salt: "ab".repeat(32) }, error: null });
});
it("never falls back to sending a master passphrase on Auth errors", async () => {
  fake.signIn.mockResolvedValue({ data: {}, error: new Error("offline") });
  await useAuthStore.getState().signIn("alice@example.test", "master passphrase");
  expect(fake.signIn).toHaveBeenCalledExactlyOnceWith({
    email: "alice@example.test",
    password: "derived-auth-fixture",
  });
  expect(useAuthStore.getState().vaultKey).toBeNull();
});
it("does not restore a key when logout happens during key derivation", async () => {
  fake.signIn.mockResolvedValue({ data: { user, session }, error: null });
  let resolve!: (value: unknown) => void;
  fake.single.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const pending = useAuthStore.getState().signIn("alice@example.test", "master passphrase");
  await vi.waitFor(() => expect(fake.single).toHaveBeenCalled());
  await useAuthStore.getState().signOut();
  resolve({ data: { vault_salt: "ab".repeat(32) }, error: null });
  await pending;
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(useAuthStore.getState().session).toBeNull();
});
it("clears authorization tokens and keys on user change and inactivity lock", () => {
  const cleanup = useAuthStore.getState().initSession();
  useAuthStore.setState({ user, session, vaultKey: {} as CryptoKey });
  useDownloadAuthStore.getState().setDownloadAuthToken("a".repeat(64));
  fake.callback?.("SIGNED_IN", { user: { id: "bob" } });
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(useDownloadAuthStore.getState().downloadAuthToken).toBeNull();
  cleanup();

  useAuthStore.setState({ user, session, vaultKey: {} as CryptoKey });
  useDownloadAuthStore.getState().setDownloadAuthToken("b".repeat(64));
  useAuthStore.getState().lockVaultInMemory();
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(useAuthStore.getState().session).toBeNull();
  expect(useAuthStore.getState().user).toBeNull();
  expect(useDownloadAuthStore.getState().downloadAuthToken).toBeNull();
  expect(fake.signOut).toHaveBeenCalledWith({ scope: "local" });
});
it("never retains registration password in RAM and asks to sign in after OTP confirmation", async () => {
  fake.signUp.mockResolvedValue({ data: { user, session: null }, error: null });
  await useAuthStore.getState().signUp("alice@example.test", "long registration passphrase");
  expect(useAuthStore.getState().isAwaitingOtp).toBe(true);
  fake.verifyOtp.mockResolvedValue({ data: { user, session }, error: null });
  expect(await useAuthStore.getState().verifySignUpOtp("123456")).toBe(true);
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(useAuthStore.getState().authSuccessMessage).toContain("Cuenta confirmada");
});
it("handles OTP resend failures, invalid input, breached password and cancellation", async () => {
  const auth = useAuthStore.getState();
  expect(await auth.resendSignUpOtp()).toBe(false);
  expect(await auth.verifySignUpOtp("wrong")).toBe(false);
  auth.clearError();
  expect(useAuthStore.getState().error).toBeNull();
  fake.assertNotBreached.mockRejectedValueOnce(new Error("filtraciones"));
  await auth.signUp(user.email!, "long breached passphrase");
  expect(useAuthStore.getState().error).toContain("filtraciones");
  expect(fake.signUp).not.toHaveBeenCalled();
  fake.signUp.mockResolvedValue({ data: { user, session: null }, error: null });
  await auth.signUp(user.email!, "registration password");
  fake.resend.mockResolvedValueOnce({ error: new Error("offline") }).mockResolvedValueOnce({ error: null });
  expect(await auth.resendSignUpOtp()).toBe(false);
  expect(await auth.resendSignUpOtp()).toBe(true);
  auth.cancelOtpFlow();
  expect(useAuthStore.getState().otpEmail).toBeNull();
  auth.lockVaultInMemory();
  auth.clearAuthSuccessMessage();
  expect(useAuthStore.getState().authSuccessMessage).toBeNull();
});
it("requires a confirmed second factor before deriving the key", async () => {
  const auth = useAuthStore.getState();
  const enrolled = { ...user, factors: [{ factor_type: "totp", status: "verified", id: "factor" }] };
  fake.signIn.mockResolvedValue({ data: { user: enrolled, session } });
  await auth.signIn(user.email!, "example user password");
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(fake.single).not.toHaveBeenCalled();
  fake.challenge.mockResolvedValueOnce({ error: new Error("bad code") }).mockResolvedValueOnce({ error: null, data: session });
  await auth.signIn(user.email!, "example user password", "000000");
  expect(useAuthStore.getState().vaultKey).toBeNull();
  await auth.signIn(user.email!, "example user password", "123456");
  expect(fake.challenge).toHaveBeenLastCalledWith({ factorId: "factor", code: "123456" });
  expect(useAuthStore.getState().vaultKey).not.toBeNull();
});
it.each([
  { data: { user: { ...user, identities: [] }, session: null }, error: null },
  { data: { user: null }, error: { code: "email_exists", message: "Already registered" } },
  { data: { user: null }, error: { code: "user_already_exists", message: "Duplicate" } },
  { data: { user: null }, error: new Error("User already registered") },
])("returns a neutral anti-enumeration response for an existing account (%#)", async (result) => {
  fake.signUp.mockResolvedValueOnce(result);
  const auth = useAuthStore.getState();
  await auth.signUp(user.email!, "long registration passphrase");
  expect(useAuthStore.getState()).toMatchObject({
    isAwaitingOtp: true,
    otpEmail: user.email,
    isLoading: false,
    error: null,
    authSuccessMessage: expect.stringContaining("Si el correo es elegible"),
  });
  expect(fake.signIn).not.toHaveBeenCalled();
});
it("preserves unrelated provider errors during signUp", async () => {
  const auth = useAuthStore.getState();
  fake.signUp.mockResolvedValueOnce({ data: {}, error: new Error("offline") });
  await auth.signUp(user.email!, "long registration passphrase");
  expect(useAuthStore.getState().error).toBe("offline");
  expect(useAuthStore.getState().isAwaitingOtp).toBe(false);
});
