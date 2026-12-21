import { describe, expect, it } from "vitest";
import { setup, documentId, versionId, password } from "./gatewayFixture";
describe("server authorization", () => {
  it("rejects missing/invalid sessions before using service privileges", async () => {
    const a = setup();
    expect((await a.call({ action: "status" }, "")).status).toBe(401);
    expect(a.calls).toHaveLength(0);
    const b = setup({ invalidSession: true });
    expect((await b.call({ action: "status" })).status).toBe(401);
    expect(b.calls).toHaveLength(1);
  });
  it("rejects unapproved origins and unexpected actions", async () => {
    const a = setup();
    expect((await a.call({}, "Bearer test", "https://evil.example")).status).toBe(403);
    expect((await a.call({ action: "anything" })).status).toBe(400);
  });
  it("never exposes verifiers or service credentials in status and tags rate-limit kind", async () => {
    const a = setup();
    const response = await a.call({ action: "status" });
    expect(await response.json()).toEqual({ configured: true });
    const rl = a.fakeFetch.mock.calls.find(([u]) => String(u).endsWith("/reserve_vault_attempt"));
    expect(JSON.parse(String(rl?.[1]?.body)).p_kind).toBe("status");
  });
  it("reserves rate limits before credential work", async () => {
    const a = setup({ limited: true });
    expect((await a.call({ action: "verify", password })).status).toBe(429);
    expect(a.calls.some((p) => p.includes("vault_credentials"))).toBe(false);
  });
  it("records failures on wrong password without reaching Storage", async () => {
    const a = setup();
    expect((await a.call({ action: "download", versionId, password: "wrong" })).status).toBe(403);
    expect(a.calls).toContain("/rest/v1/rpc/record_vault_failure");
    expect(a.calls.some((p) => p.includes("/storage/"))).toBe(false);
  });
  it("issues, validates and revokes ephemeral auth tokens instead of caching plaintext passwords", async () => {
    const a = setup();
    const verified = await a.call({ action: "verify", password });
    expect(verified.status).toBe(200);
    const { authToken } = await verified.json();
    expect(authToken).toMatch(/^[a-f0-9]{64}$/);
    expect(a.calls).toContain("/rest/v1/rpc/reset_vault_failures");
    expect((await a.call({ action: "download", versionId, authToken })).status).toBe(200);
    expect((await a.call({ action: "download", versionId, authToken: "bad-token" })).status).toBe(403);
    expect((await a.call({ action: "revoke-tokens" })).status).toBe(200);
    expect((await a.call({ action: "download", versionId, authToken })).status).toBe(403);
  });
  it("checks distinctness without recording password failures", async () => {
    const a = setup();
    expect(await (await a.call({ action: "check-distinct", password: "different candidate password" })).json()).toEqual({
      ok: true,
      distinct: true,
    });
    expect(await (await a.call({ action: "check-distinct", password })).json()).toEqual({ ok: true, distinct: false });
    expect(a.calls).not.toContain("/rest/v1/rpc/record_vault_failure");
    expect((await a.call({ action: "check-distinct", password: "" })).status).toBe(400);
    const unconfigured = setup({ configured: false });
    expect(await (await unconfigured.call({ action: "check-distinct", password })).json()).toEqual({ ok: true, distinct: true });
  });
  it("does not let an owner change an existing second password and creates verifier on server", async () => {
    expect((await setup().call({ action: "setup", password })).status).toBe(409);
    const a = setup({ configured: false });
    expect((await a.call({ action: "setup", password })).status).toBe(200);
    const stored = a.fakeFetch.mock.calls.find(([url, init]) => String(url).endsWith("vault_credentials") && init?.method === "POST");
    expect(String(stored?.[1]?.body)).not.toContain(password);
  });
  it("rejects cross-user downloads, invalid UUID storage paths and audit failures", async () => {
    const a = setup({ wrongOwner: true });
    expect((await a.call({ action: "download", versionId, password })).status).toBe(404);
    expect((await a.call({ action: "delete", documentId, password })).status).toBe(404);
    expect(a.calls.some((p) => p.includes("/storage/"))).toBe(false);
    expect((await setup({ badStoragePath: true }).call({ action: "download", versionId, password })).status).toBe(404);
    expect((await setup({ badStoragePath: true }).call({ action: "delete", documentId, password })).status).toBe(503);
    expect((await setup({ failAudit: true }).call({ action: "download", versionId, password })).status).toBe(503);
  });
  it("grants a short-lived download, finalizes deletion safely and bounds streamed bodies", async () => {
    const a = setup();
    const result = await a.call({ action: "download", versionId, password });
    expect(result.status).toBe(200);
    expect((await result.json()).url).toContain("/storage/v1/object/sign/");
    expect(a.calls).toContain("/rest/v1/audit_logs");
    const b = setup({ failDelete: true });
    expect((await b.call({ action: "delete", documentId, password })).status).toBe(503);
    expect(b.calls).not.toContain("/rest/v1/rpc/finish_vault_delete");
    const c = setup();
    expect((await c.call({ action: "delete", documentId, password })).status).toBe(200);
    expect(c.calls.indexOf("/rest/v1/rpc/finish_vault_delete")).toBeGreaterThan(c.calls.indexOf("/storage/v1/object/vault_files"));
    expect((await setup().call({ action: "verify", password: "x".repeat(9000) })).status).toBe(413);
  });
});

const secondDocumentId = "55555555-5555-4555-8555-555555555555";
describe("server batch deletion and rotation", () => {
  it("validates batches, ownership and reports partial failures", async () => {
    for (const documentIds of [[], [documentId, documentId], ["malformed"], Array(51).fill(documentId)]) {
      const a = setup();
      expect((await a.call({ action: "delete-batch", documentIds, password })).status).toBe(400);
      expect(a.calls.some((p) => p.includes("/storage/") || p.includes("begin_vault_delete"))).toBe(false);
    }
    const mixed = setup({ missingOwner: secondDocumentId });
    expect((await mixed.call({ action: "delete-batch", documentIds: [documentId, secondDocumentId], password })).status).toBe(404);
    expect((await setup().call({ action: "delete-batch", documentIds: [documentId], password: "wrong" })).status).toBe(403);
    const ok = setup();
    expect(await (await ok.call({ action: "delete-batch", documentIds: [documentId, secondDocumentId], password })).json()).toEqual({
      ok: true,
      deletedIds: [documentId, secondDocumentId],
      failedIds: [],
    });
    const partial = setup({ failDeleteFor: secondDocumentId });
    expect(await (await partial.call({ action: "delete-batch", documentIds: [documentId, secondDocumentId], password })).json()).toEqual({
      ok: true,
      deletedIds: [documentId],
      failedIds: [secondDocumentId],
    });
  });
  it("blocks missing MFA, rotates credentials revoking tokens and rejects invalid bodies", async () => {
    const mfa = setup({ missingFactor: true });
    expect((await mfa.call({ action: "status" })).status).toBe(403);
    expect(mfa.calls).toEqual(["/auth/v1/user", "/rest/v1/rpc/vault_factor_ok"]);
    const a = setup();
    const next = "new independent authorization credential";
    for (const candidate of [password, "short", null, "x".repeat(1025)])
      expect((await a.call({ action: "rotate", password, next: candidate })).status).toBe(400);
    expect((await a.call({ action: "rotate", password, next })).status).toBe(200);
    expect(a.calls).toContain("/rest/v1/rpc/revoke_vault_auth_tokens");
    expect((await setup({ conflict: true }).call({ action: "rotate", password, next })).status).toBe(409);
    const unconfigured = setup({ configured: false });
    expect((await unconfigured.call({ action: "setup", password: "" })).status).toBe(400);
    expect((await unconfigured.call({ action: "setup", password: "short" })).status).toBe(400);
    expect((await unconfigured.call({ action: "verify", password })).status).toBe(403);
    for (const body of [null, "broken", []]) expect((await unconfigured.call(body)).status).toBe(400);
  });
});
