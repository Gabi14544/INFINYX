import { afterEach, vi, it, expect } from "vitest";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});
it("rejects an incomplete edge configuration", async () => {
  const serve = vi.fn();
  vi.stubGlobal("Deno", { env: { get: () => undefined }, serve });
  await expect(import("../supabase/functions/vault-access/index.ts")).rejects.toThrow("configuration");
  expect(serve).not.toHaveBeenCalled();
});
it("binds the configured edge origin and never returns server credentials", async () => {
  const serve = vi.fn();
  const allowed = "https://site.example";
  const env: Record<string, string> = {
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "private-key",
    VAULT_ALLOWED_ORIGINS: " , " + allowed + ", ",
  };
  vi.stubGlobal("Deno", { env: { get: (key: string) => env[key] }, serve });
  await import("../supabase/functions/vault-access/index.ts");
  const [handler] = serve.mock.calls[0]!;
  const result = await handler(
    new Request("https://example.supabase.co/functions/v1/vault-access", { method: "OPTIONS", headers: { origin: allowed } }),
  );
  expect(result.status).toBe(204);
  expect(result.headers.get("access-control-allow-origin")).toBe(allowed);
  expect(await result.text()).not.toContain("private-key");
});
