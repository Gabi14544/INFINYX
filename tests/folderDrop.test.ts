import { expect, it, vi } from "vitest";
import { extractDroppedFiles } from "../src/features/vault/utils/folderUpload";

function drop(...items: Partial<DataTransferItem>[]) {
  return { items, files: [] } as unknown as DataTransfer;
}

it("keeps a dropped File even when the WebKit entry has no readable path", async () => {
  const file = new File(["demo"], "demo.txt");
  const read = vi.fn(() => {
    throw new Error("Path does not exist");
  });
  const entry = { name: file.name, isFile: true, file: read } as unknown as FileSystemFileEntry;
  const result = await extractDroppedFiles(drop({ getAsFile: () => file, webkitGetAsEntry: () => entry }));
  expect(result).toEqual([{ file }]);
  expect(read).not.toHaveBeenCalled();
});

it("preserves folder paths and reads entries when the browser cannot supply a File directly", async () => {
  const file = new File(["a"], "a.txt");
  const child = {
    name: file.name,
    isFile: true,
    file: (resolve: FileCallback) => resolve(file),
  } as FileSystemFileEntry;
  const batches = [[child], []];
  const folder = {
    name: "Docs",
    isDirectory: true,
    createReader: () => ({ readEntries: (ok: FileSystemEntriesCallback) => ok(batches.shift() ?? []) }),
  } as FileSystemDirectoryEntry;
  const result = await extractDroppedFiles(
    drop(
      { webkitGetAsEntry: () => folder, getAsFile: () => new File([], "Docs") },
      { webkitGetAsEntry: () => child, getAsFile: () => null },
    ),
  );
  expect(result).toEqual([{ file, relativePath: "Docs/a.txt" }, { file }]);
});
