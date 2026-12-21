import { describe, expect, it, vi } from "vitest";
import { assertNotBreached, checkBreachedPassword } from "../src/core/crypto/pwnedCheck";
import { createCleanupHandler } from "../supabase/functions/vault-cleanup/handler";
import { buildConnectSrc, escapeHtml } from "../scripts/pages";

describe("HIBP k-anonymity breached password check", () => {
  it("sends only the 5-char SHA-1 prefix with padding and detects breaches", async () => {
    // SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(String(url)).toBe("https://api.pwnedpasswords.com/range/5BAA6");
      expect((init?.headers as Record<string, string> | undefined)?.["Add-Padding"]).toBe("true");
      return new Response("00000000000000000000000000000000000:0\n1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\n");
    });
    expect(await checkBreachedPassword("password", fetcher as typeof fetch, true)).toEqual({
      breached: true,
      count: 3861493,
    });
    await expect(assertNotBreached("password", fetcher as typeof fetch, true)).rejects.toThrow("filtraciones");
  });

  it("allows clean passwords, respects disabled flag and fails open on errors", async () => {
    const clean = vi.fn(async () => new Response("FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0\n"));
    expect(await checkBreachedPassword("unique-strong-passphrase-2026!", clean as typeof fetch, true)).toEqual({
      breached: false,
      count: 0,
    });
    await expect(assertNotBreached("unique-strong-passphrase-2026!", clean as typeof fetch, true)).resolves.toBeUndefined();
    expect(await checkBreachedPassword("password", clean as typeof fetch, false)).toEqual({
      breached: false,
      count: 0,
      skipped: true,
    });
    const httpErr = vi.fn(async () => new Response("", { status: 503 }));
    expect(await checkBreachedPassword("password", httpErr as typeof fetch, true)).toEqual({
      breached: false,
      count: 0,
      skipped: true,
    });
    const netErr = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await checkBreachedPassword("password", netErr as typeof fetch, true)).toEqual({
      breached: false,
      count: 0,
      skipped: true,
    });
  });
});

describe("vault-cleanup handler", () => {
  const secret = "s".repeat(40);
  const orphan = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/33333333-3333-4333-8333-333333333333.enc";
  const relinked = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/44444444-4444-4444-8444-444444444444.enc";

  it("rejects unauthorized callers and deletes only still-unlinked UUID paths", async () => {
    const deleted: string[] = [];
    const fakeFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const path = String(url).replace("https://project.supabase.co", "");
      if (path === "/rest/v1/rpc/unlinked_vault_objects") {
        return new Response(
          JSON.stringify([
            { path: orphan, uploaded_at: "2026-01-01T00:00:00Z" },
            { path: relinked, uploaded_at: "2026-01-01T00:00:00Z" },
            { path: "invalid/path.enc", uploaded_at: "2026-01-01T00:00:00Z" },
          ]),
        );
      }
      if (path.startsWith("/rest/v1/document_versions")) {
        return new Response(JSON.stringify([{ storage_path: relinked }]));
      }
      if (path === "/storage/v1/object/vault_files" && init?.method === "DELETE") {
        deleted.push(...JSON.parse(String(init.body)).prefixes);
        return new Response("[]");
      }
      return new Response("{}", { status: 500 });
    });
    const handler = createCleanupHandler(
      { url: "https://project.supabase.co", serviceKey: "svc", cleanupSecret: secret },
      fakeFetch as typeof fetch,
    );
    expect((await handler(new Request("https://fn", { method: "GET" }))).status).toBe(405);
    expect((await handler(new Request("https://fn", { method: "POST", headers: { authorization: "Bearer wrong" } }))).status).toBe(401);
    const res = await handler(new Request("https://fn", { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, scanned: 3, removed: 1 });
    expect(deleted).toEqual([orphan]);
  });
});

describe("static page escaping and dynamic CSP connect-src", () => {
  it("escapes HTML special characters and narrows connect-src to exact Supabase origin", () => {
    expect(escapeHtml(`<a href="x">&'test'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;test&#39;&lt;/a&gt;");
    expect(buildConnectSrc("https://abc123.supabase.co", true)).toBe(
      "'self' https://abc123.supabase.co wss://abc123.supabase.co https://api.pwnedpasswords.com",
    );
    expect(buildConnectSrc("https://abc123.supabase.co", false)).toBe(
      "'self' https://abc123.supabase.co wss://abc123.supabase.co",
    );
    expect(buildConnectSrc(undefined, false)).toBe("'self' https://*.supabase.co wss://*.supabase.co");
  });
});
