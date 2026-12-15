import { encryptMetadata } from "../../../../core/crypto/vaultCrypto";
import { it, describe, expect } from "vitest";
import { fake, key } from "./batchFixture";
import { clearSensitiveState } from "../../../../shared/lib/sensitiveState";
import { decryptMetadata } from "../../../../core/crypto/vaultCrypto";
import { useVaultStore } from "../useVaultStore";
describe("v2 folder uploads", () => {
  it("encrypts relative paths and uses the same sequential pipeline for every file", async () => {
    const items = [
      { file: new File(["one"], "a.txt"), logicalName: "Clients/2026/a.txt" },
      { file: new File(["two"], "b.txt"), logicalName: "Clients/2026/b.txt" },
    ];
    const progress: number[] = [];
    const unsubscribe = useVaultStore.subscribe((s) => {
      if (s.batchUploadProgress) progress.push(s.batchUploadProgress.current);
    });
    const result = await useVaultStore.getState().uploadDocumentsBatch(items, key);
    unsubscribe();
    expect(result.failedFiles).toEqual([]);
    expect(result.uploadedIds).toHaveLength(2);
    expect(progress).toContain(1);
    expect(progress).toContain(2);
    expect(JSON.stringify(fake.rpc.mock.calls)).not.toContain("Clients/");
    for (const [index, call] of fake.rpc.mock.calls.entries()) {
      const args = call[1];
      const metadata = await decryptMetadata(args.p_metadata, key, {
        userId: fake.state.user.id,
        documentId: args.p_document_id,
        versionNumber: args.p_version_number,
      });
      expect(metadata.name).toBe(items[index]!.logicalName);
    }
    expect(
      useVaultStore
        .getState()
        .documents.map((d) => d.name)
        .sort(),
    ).toEqual(items.map((i) => i.logicalName).sort());
    expect(useVaultStore.getState().batchUploadProgress?.uploaded).toBe(2);
    expect(useVaultStore.getState().uploadStatus).toBe("done");
    expect(useVaultStore.getState().error).toBeNull();
  });
  it("versions a previously uploaded logical name without querying its plaintext", async () => {
    const file = new File(["one"], "a.txt");
    const first = await useVaultStore.getState().uploadDocument(file, key, "Folder/a.txt");
    const second = await useVaultStore.getState().uploadDocument(file, key, "Folder/a.txt");
    expect(second).toBe(first);
    expect(fake.rpc.mock.calls.map((c) => c[1].p_version_number)).toEqual([1, 2]);
    expect(fake.from.mock.calls.every((c) => c[0] === "documents" || c[0] === "document_versions")).toBe(true);
  });
  it("reports partial commits as failures and keeps the successful catalog entries", async () => {
    fake.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error("Upload failed") });
    const result = await useVaultStore
      .getState()
      .uploadDocumentsBatch([{ file: new File(["a"], "a.txt") }, { file: new File(["b"], "b.txt") }], key);
    expect(result.uploadedIds).toHaveLength(1);
    expect(result.failedFiles).toEqual(["b.txt"]);
    expect(useVaultStore.getState().documents.map((d) => d.name)).toEqual(["a.txt"]);
    expect(useVaultStore.getState().uploadStatus).toBe("error");
  });
  it("stops a folder after lock instead of uploading the next file", async () => {
    fake.upload.mockImplementationOnce(async () => {
      clearSensitiveState();
      fake.state.vaultKey = null;
      return { error: null };
    });
    const result = await useVaultStore
      .getState()
      .uploadDocumentsBatch([{ file: new File(["a"], "a.txt") }, { file: new File(["b"], "b.txt") }], key);
    expect(fake.upload).toHaveBeenCalledTimes(1);
    expect(fake.rpc).not.toHaveBeenCalled();
    expect(result.uploadedIds).toEqual([]);
    expect(useVaultStore.getState().documents).toEqual([]);
    expect(useVaultStore.getState().batchUploadProgress).toBeNull();
  });
});

it("loads a catalog beyond the default 1000-row limit in bounded ID queries", async () => {
  const now = new Date().toISOString();
  fake.rows = Array.from({ length: 1001 }, (_, i) => ({
    id: "doc-" + i,
    user_id: fake.state.user.id,
    deleting: false,
    created_at: now,
    updated_at: now,
  }));
  fake.versions = await Promise.all(
    fake.rows.map(async (row) => ({
      id: "version-" + row.id,
      document_id: row.id,
      version_number: 1,
      storage_path: "path",
      iv: "ab".repeat(12),
      created_at: now,
      encrypted_metadata: await encryptMetadata(
        {
          name: `Folder/${row.id}.txt`,
          mimeType: "text/plain",
          size: 1,
          sha256: "a".repeat(64),
        },
        key,
        { userId: fake.state.user.id, documentId: row.id, versionNumber: 1 },
      ),
    })),
  );
  await useVaultStore.getState().fetchDocuments();
  expect(useVaultStore.getState().error).toBeNull();
  expect(useVaultStore.getState().documents).toHaveLength(1001);
  expect(fake.pageReads).toEqual([
    [0, 499],
    [500, 999],
    [1000, 1499],
  ]);
  expect(fake.versionReads).toHaveLength(11);
  expect(Math.max(...fake.versionReads.map((ids) => ids.length))).toBe(100);
});
