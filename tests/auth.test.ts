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
  callback: null as null | ((event: string, session: unknown) => void),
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
    from: () => ({ select: () => ({ eq: () => ({ single: fake.single }) }) }),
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
  fake.single.mockResolvedValue({
    data: { vault_salt: "ab".repeat(32) },
    error: null,
  });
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
it("clears second passwords and keys on a change of authenticated user", () => {
  const cleanup = useAuthStore.getState().initSession();
  useAuthStore.setState({ user, session, vaultKey: {} as CryptoKey });
  useDownloadAuthStore.getState().setDownloadSessionPassword("test secret");
  fake.callback?.("SIGNED_IN", { user: { id: "bob" } });
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(useDownloadAuthStore.getState().downloadSessionPassword).toBeNull();
  cleanup();
});
it("clears authorization passwords on inactivity lock", () => {
  useAuthStore.setState({ user, session, vaultKey: {} as CryptoKey });
  useDownloadAuthStore.getState().setDownloadSessionPassword("test secret");
  useAuthStore.getState().lockVaultInMemory();
  expect(useAuthStore.getState().vaultKey).toBeNull();
  expect(useDownloadAuthStore.getState().downloadSessionPassword).toBeNull();
});
it("expires the registration passphrase while allowing email verification", async () => {
  vi.useFakeTimers();
  try {
    fake.signUp.mockResolvedValue({
      data: { user, session: null },
      error: null,
    });
    await useAuthStore.getState().signUp("alice@example.test", "long registration passphrase");
    expect(useAuthStore.getState().isAwaitingOtp).toBe(true);
    await vi.advanceTimersByTimeAsync(600_001);
    expect(useAuthStore.getState().tempRegistrationPassword).toBeNull();
    fake.verifyOtp.mockResolvedValue({ data: { user, session }, error: null });
    expect(await useAuthStore.getState().verifySignUpOtp("123456")).toBe(true);
    expect(useAuthStore.getState().vaultKey).toBeNull();
    expect(useAuthStore.getState().authSuccessMessage).toContain("Cuenta confirmada");
  } finally {
    vi.useRealTimers();
  }
});
it("handles OTP resend failures, invalid input and cancellation", async () => {
  const auth = useAuthStore.getState();
  expect(await auth.resendSignUpOtp()).toBe(false);
  expect(await auth.verifySignUpOtp("wrong")).toBe(false);
  auth.clearError();
  expect(useAuthStore.getState().error).toBeNull();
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
])("never stores a registration secret or enables resend for an existing account (%#)", async (result) => {
  fake.signUp.mockResolvedValueOnce(result);
  const auth = useAuthStore.getState();
  expect(await auth.signUp(user.email!, "long registration passphrase")).toBe("existing");
  expect(useAuthStore.getState()).toMatchObject({
    isAwaitingOtp: false,
    otpEmail: null,
    tempRegistrationPassword: null,
    registrationExpiresAt: null,
    isLoading: false,
    error: expect.stringContaining("Ya existe una cuenta"),
  });
  expect(await auth.resendSignUpOtp()).toBe(false);
  expect(fake.resend).not.toHaveBeenCalled();
  expect(fake.signIn).not.toHaveBeenCalled();
});

it("accepts a genuine email registration and preserves unrelated provider errors", async () => {
  const auth = useAuthStore.getState();
  fake.signUp.mockResolvedValueOnce({ data: {}, error: new Error("offline") });
  await auth.signUp(user.email!, "long registration passphrase");
  expect(useAuthStore.getState().error).toBe("offline");
  expect(useAuthStore.getState().isAwaitingOtp).toBe(false);
  fake.signUp.mockResolvedValueOnce({ data: { user: { ...user, identities: [{ provider: "email" }] }, session: null } });
  await auth.signUp(user.email!, "long registration passphrase");
  expect(useAuthStore.getState().isAwaitingOtp).toBe(true);
  auth.cancelOtpFlow();
});
