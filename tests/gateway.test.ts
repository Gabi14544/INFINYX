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
  it("never exposes verifiers or service credentials in status", async () => {
    const a = setup();
    const response = await a.call({ action: "status" });
    expect(await response.json()).toEqual({ configured: true });
  });
  it("reserves rate limits before credential work", async () => {
    const a = setup({ limited: true });
    expect((await a.call({ action: "verify", password })).status).toBe(429);
    expect(a.calls.some((p) => p.includes("vault_credentials"))).toBe(false);
  });
  it("rejects a wrong password without reaching Storage", async () => {
    const a = setup();
    expect((await a.call({ action: "download", versionId, password: "wrong" })).status).toBe(403);
    expect(a.calls.some((p) => p.includes("/storage/"))).toBe(false);
  });
  it("does not let an owner change an existing second password", async () => {
    const a = setup();
    expect((await a.call({ action: "setup", password })).status).toBe(409);
  });
  it("creates a verifier only on the server", async () => {
    const a = setup({ configured: false });
    expect((await a.call({ action: "setup", password })).status).toBe(200);
    const stored = a.fakeFetch.mock.calls.find(([url, init]) => String(url).endsWith("vault_credentials") && init?.method === "POST");
    expect(String(stored?.[1]?.body)).not.toContain(password);
  });
  it("rejects cross-user downloads and deletes before touching Storage", async () => {
    const a = setup({ wrongOwner: true });
    expect((await a.call({ action: "download", versionId, password })).status).toBe(404);
    expect((await a.call({ action: "delete", documentId, password })).status).toBe(404);
    expect(a.calls.some((p) => p.includes("/storage/"))).toBe(false);
  });
  it("grants a short-lived download and records server authorization", async () => {
    const a = setup();
    const result = await a.call({ action: "download", versionId, password });
    expect(result.status).toBe(200);
    expect((await result.json()).url).toContain("/storage/v1/object/sign/");
    expect(a.calls).toContain("/rest/v1/audit_logs");
  });
  it("does not release the URL when audit insertion fails", async () => {
    const a = setup({ failAudit: true });
    expect((await a.call({ action: "download", versionId, password })).status).toBe(503);
  });
  it("preserves metadata when Storage deletion fails", async () => {
    const a = setup({ failDelete: true });
    expect((await a.call({ action: "delete", documentId, password })).status).toBe(503);
    expect(a.calls).not.toContain("/rest/v1/rpc/finish_vault_delete");
  });
  it("finalizes deletion only after successful Storage removal", async () => {
    const a = setup();
    expect((await a.call({ action: "delete", documentId, password })).status).toBe(200);
    expect(a.calls.indexOf("/rest/v1/rpc/finish_vault_delete")).toBeGreaterThan(a.calls.indexOf("/storage/v1/object/vault_files"));
  });
  it("bounds streamed request bodies", async () => {
    const a = setup();
    expect((await a.call({ action: "verify", password: "x".repeat(9000) })).status).toBe(413);
  });
});

const secondDocumentId = "55555555-5555-4555-8555-555555555555";
describe("server batch deletion", () => {
  it("rejects malformed, duplicate and oversized batches before touching Storage", async () => {
    for (const documentIds of [[], [documentId, documentId], ["malformed"], Array(51).fill(documentId)]) {
      const a = setup();
      expect((await a.call({ action: "delete-batch", documentIds, password })).status).toBe(400);
      expect(a.calls.some((p) => p.includes("/storage/") || p.includes("begin_vault_delete"))).toBe(false);
    }
  });
  it("validates all owners before deleting any item of a mixed batch", async () => {
    const a = setup({ missingOwner: secondDocumentId });
    expect(
      (
        await a.call({
          action: "delete-batch",
          documentIds: [documentId, secondDocumentId],
          password,
        })
      ).status,
    ).toBe(404);
    expect(a.calls.some((p) => p.includes("/storage/") || p.includes("begin_vault_delete"))).toBe(false);
  });
  it("requires the second password for bulk actions too", async () => {
    const a = setup();
    expect(
      (
        await a.call({
          action: "delete-batch",
          documentIds: [documentId],
          password: "wrong",
        })
      ).status,
    ).toBe(403);
    expect(a.calls.some((p) => p.includes("/storage/"))).toBe(false);
  });
  it("finalizes each success and returns only confirmed ids", async () => {
    const a = setup();
    const response = await a.call({
      action: "delete-batch",
      documentIds: [documentId, secondDocumentId],
      password,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      deletedIds: [documentId, secondDocumentId],
      failedIds: [],
    });
    expect(a.calls.filter((p) => p.endsWith("/finish_vault_delete"))).toHaveLength(2);
  });
  it("reports partial failures and never finalizes the failed Storage deletion", async () => {
    const a = setup({ failDeleteFor: secondDocumentId });
    const response = await a.call({
      action: "delete-batch",
      documentIds: [documentId, secondDocumentId],
      password,
    });
    expect(await response.json()).toEqual({
      ok: true,
      deletedIds: [documentId],
      failedIds: [secondDocumentId],
    });
    const finalized = a.fakeFetch.mock.calls
      .filter(([url]) => String(url).endsWith("/finish_vault_delete"))
      .map(([, init]) => JSON.parse(String(init?.body)).p_document_id);
    expect(finalized).toEqual([documentId]);
  });
});
it("blocks accounts needing a second factor before privileged actions", async () => {
  const a = setup({ missingFactor: true });
  expect((await a.call({ action: "status" })).status).toBe(403);
  expect(a.calls).toEqual(["/auth/v1/user", "/rest/v1/rpc/vault_factor_ok"]);
});
it("rotates the verifier conditionally and rejects invalid secrets", async () => {
  const a = setup();
  const next = "new independent authorization credential";
  for (const candidate of [password, "short", null, "x".repeat(1025)])
    expect((await a.call({ action: "rotate", password, next: candidate })).status).toBe(400);
  expect((await a.call({ action: "rotate", password, next })).status).toBe(200);
  const change = a.fakeFetch.mock.calls.find((c) => c[1]?.method === "PATCH");
  expect(String(change?.[0])).toContain("&salt=eq.");
  expect(String(change?.[1]?.body)).not.toContain(next);
  expect((await setup({ conflict: true }).call({ action: "rotate", password, next })).status).toBe(409);
});
it("rejects empty passwords, short setup and broken bodies", async () => {
  const a = setup({ configured: false });
  expect((await a.call({ action: "setup", password: "" })).status).toBe(400);
  expect((await a.call({ action: "setup", password: "short" })).status).toBe(400);
  expect((await a.call({ action: "verify", password })).status).toBe(403);
  for (const body of [null, "broken", []]) expect((await a.call(body)).status).toBe(400);
});
