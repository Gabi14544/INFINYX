import { expect, it } from "vitest";
import { encryptBuffer, decryptBuffer, deriveKey, hexToBuffer } from "../src/core/crypto/vaultCrypto";
import { createEnvelope, legacyBytes, randomSecret, openEnvelope, unlockEnvelope } from "../src/core/crypto/envelope";
import { sealBackup, restoreBackup } from "../src/core/crypto/backup";
import { empty, edit, changeFolder, selectDocs, sealLibrary, openLibrary, defaults } from "../src/features/library/model";
import { progress } from "../src/features/vault/components/progress";
import type { VaultDocument } from "../src/shared/types";
const pass = "private master test password";
const raw = new TextEncoder().encode("private content").buffer;
const salt = "ab".repeat(32);
const legacy = () => deriveKey(pass, new Uint8Array(hexToBuffer(salt)));
it("retains v2 ciphertext after a master change and recovery", async () => {
  const key = await legacy();
  const ctx = { userId: "test", documentId: "doc", versionNumber: 1 };
  const file = await encryptBuffer(raw, key, ctx);
  const bytes = await legacyBytes(pass, salt);
  const code = randomSecret();
  const env = await createEnvelope(bytes, pass + "2", code, "test");
  const next = await unlockEnvelope(env, pass + "2", "test");
  expect(next.extractable).toBe(false);
  expect(await decryptBuffer(file.cipherBuffer, next, file.iv, ctx)).toEqual(raw);
  expect(await openEnvelope(env, code, "test", "recovery")).toEqual(bytes);
  await expect(openEnvelope(env, code, "other", "recovery")).rejects.toThrow();
  await expect(openEnvelope(env, pass, "test", "primary")).rejects.toThrow();
  await expect(openEnvelope({ ...env, primary: "" }, pass, "test", "primary")).rejects.toThrow();
  await expect(createEnvelope(bytes, "short", code, "test")).rejects.toThrow();
  await expect(legacyBytes(pass, "ab")).rejects.toThrow();
});
it("round trips encrypted exports and refuses altered or invalid archives", async () => {
  const data = await (await sealBackup(raw, pass)).arrayBuffer();
  expect(await restoreBackup(data, pass)).toEqual(raw);
  await expect(restoreBackup(data, pass + "x")).rejects.toThrow();
  new Uint8Array(data)[48] ^= 1;
  await expect(restoreBackup(data, pass)).rejects.toThrow();
  await expect(restoreBackup(raw, pass)).rejects.toThrow();
  await expect(sealBackup(raw, "")).rejects.toThrow();
});
it("authenticates organization, owner and revision", async () => {
  const key = await legacy();
  const lib = edit(empty, "doc", { tags: "Private", star: true });
  const sealed = await sealLibrary(lib, key, "alice", 1);
  expect(sealed).not.toContain("Private");
  expect(await openLibrary(sealed, key, "alice", 1)).toEqual(lib);
  await expect(openLibrary(sealed, key, "bob", 1)).rejects.toThrow();
  await expect(openLibrary(sealed, key, "alice", 2)).rejects.toThrow();
  await expect(openLibrary("bad", key, "alice", 1)).rejects.toThrow();
});
it("moves, renames, searches and restores without changing the version identity", () => {
  const docs: VaultDocument[] = Array.from({ length: 23 }, (_, i) => ({
    id: String(i),
    name: "file" + i,
    mimeType: "text/plain",
    createdAt: "",
    updatedAt: "2026-02-10",
    versionCount: i === 2 ? 2 : 1,
    latestVersion: null,
  }));
  const lib = changeFolder(empty, "", "Work");
  const marked = edit(lib, "1", { folder: "Work", tags: "green", alias: "A", star: true });
  const moved = changeFolder(marked, "Work", "Invoices");
  expect(() => changeFolder(lib, "", "Work")).toThrow();
  expect(() => changeFolder(lib, "", " ")).toThrow();
  expect(selectDocs(docs, moved, { ...defaults, section: "Recientes" })).toHaveLength(20);
  expect(selectDocs(docs, moved, { ...defaults, section: "Favoritos", folder: "Invoices", q: "green" })[0]?.name).toBe("A");
  expect(selectDocs(docs, moved, { ...defaults, order: "Nombre", ascending: true })[0]?.name).toBe("A");
  expect(selectDocs(docs, moved, { ...defaults, versions: "multi" })).toHaveLength(1);
  expect(selectDocs(docs, moved, { ...defaults, versions: "one", order: "Tamaño" })).toHaveLength(22);
  for (const patch of [{ type: "pdf" }, { since: "2026-09-01" }, { folder: "Work" }, { min: "50" }, { q: "blue" }])
    expect(selectDocs(docs, moved, { ...defaults, ...patch })).toHaveLength(0);
  const trash = edit(moved, "1", { trashed: 10 });
  expect(selectDocs(docs, trash, defaults)).toHaveLength(22);
  expect(selectDocs(docs, trash, { ...defaults, section: "Papelera" })).toHaveLength(1);
  expect(selectDocs(docs, edit(trash, "1", { trashed: 0 }), defaults)).toHaveLength(23);
  expect(docs[1]?.name).toBe("file1");
});
it("reports progress per stage and batch", () => {
  expect(progress("idle", null).progressPct).toBe(0);
  expect(progress("hashing", null).progressPct).toBe(50);
  expect(progress("uploading", { total: 2, current: 2, uploaded: 1, failed: 0, currentFileName: "x" }).progressPct).toBe(99);
  for (const stage of ["done", "error"] as const) expect(progress(stage, null).progressPct).toBe(100);
});
