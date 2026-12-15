import { it, describe, expect } from "vitest";
import { fake, doc } from "./batchFixture";
import { clearSensitiveState } from "../../../../shared/lib/sensitiveState";
import { useDownloadAuthStore } from "../useDownloadAuthStore";
import { useVaultStore } from "../useVaultStore";
describe("v2 batch deletion", () => {
  it("requires authorization without changing the local catalog", async () => {
    useVaultStore.setState({ documents: [doc("a")] });
    expect(await useVaultStore.getState().deleteDocumentsBatch(["a"])).toBe(false);
    expect(fake.access).not.toHaveBeenCalled();
    expect(useVaultStore.getState().documents).toHaveLength(1);
  });
  it("uses only the server gateway and keeps unselected documents", async () => {
    useVaultStore.setState({ documents: [doc("a"), doc("b"), doc("c")] });
    expect(await useVaultStore.getState().deleteDocumentsBatch(["a", "b"], "fresh second password")).toBe(true);
    expect(fake.access).toHaveBeenCalledWith("delete-batch", "fresh second password", { documentIds: ["a", "b"] });
    expect(fake.from).not.toHaveBeenCalled();
    expect(useVaultStore.getState().documents.map((d) => d.id)).toEqual(["c"]);
  });
  it("removes only confirmed successes and preserves failures for retry", async () => {
    useVaultStore.setState({ documents: [doc("a"), doc("b")] });
    fake.access.mockResolvedValue({
      ok: true,
      deletedIds: ["a"],
      failedIds: ["b"],
    });
    expect(await useVaultStore.getState().deleteDocumentsBatch(["a", "b"], "fresh second password")).toBe(false);
    expect(useVaultStore.getState().documents.map((d) => d.id)).toEqual(["b"]);
    expect(useVaultStore.getState().error).toContain("pendientes");
  });
  it("chunks large requests, deduplicates ids and reauthorizes each chunk", async () => {
    const ids = Array.from({ length: 51 }, (_, i) => "doc-" + i);
    useVaultStore.setState({ documents: ids.map(doc) });
    expect(await useVaultStore.getState().deleteDocumentsBatch([...ids, ids[0]!], "fresh password")).toBe(true);
    expect(fake.access).toHaveBeenCalledTimes(2);
    expect(fake.access.mock.calls.map((call) => call[2].documentIds.length)).toEqual([50, 1]);
  });
  it("preserves state and password on rejected authorization", async () => {
    useVaultStore.setState({ documents: [doc("a")] });
    fake.access.mockRejectedValue(new Error("Contraseña incorrecta"));
    expect(await useVaultStore.getState().deleteDocumentsBatch(["a"], "wrong password")).toBe(false);
    expect(useVaultStore.getState().documents).toHaveLength(1);
    expect(useDownloadAuthStore.getState().downloadSessionPassword).toBeNull();
  });
  it("does not start another chunk or restore secrets after lock", async () => {
    let finish!: (value: unknown) => void;
    fake.access.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const ids = Array.from({ length: 51 }, (_, i) => "doc-" + i);
    const pending = useVaultStore.getState().deleteDocumentsBatch(ids, "fresh password");
    clearSensitiveState();
    fake.state.vaultKey = null;
    finish({ ok: true, deletedIds: ids.slice(0, 50), failedIds: [] });
    expect(await pending).toBe(false);
    expect(fake.access).toHaveBeenCalledTimes(1);
    expect(useDownloadAuthStore.getState().downloadSessionPassword).toBeNull();
  });
});
