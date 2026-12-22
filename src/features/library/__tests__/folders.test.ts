import { describe, expect, it } from "vitest";
import { removeFolder, type Library } from "../model";

describe("removeFolder", () => {
  it("removes only the folder and preserves documents, stars, tags, aliases, and other folders", () => {
    const library: Library = {
      folders: ["Legal", "Finanzas"],
      items: {
        a: { folder: "Legal", star: true, tags: "contrato", alias: "Acuerdo.pdf" },
        b: { folder: "Finanzas", star: false },
        c: { folder: "Legal", trashed: 1700000000000 },
      },
    };
    const next = removeFolder(library, "Legal");
    expect(next.folders).toEqual(["Finanzas"]);
    expect(next.items.a).toEqual({ star: true, tags: "contrato", alias: "Acuerdo.pdf" });
    expect("folder" in next.items.a!).toBe(false);
    expect(next.items.b).toEqual({ folder: "Finanzas", star: false });
    expect(next.items.c).toEqual({ trashed: 1700000000000 });
  });

  it("leaves library unchanged when deleting a non-existent folder", () => {
    const library: Library = { folders: ["Fotos"], items: { a: { folder: "Fotos" } } };
    expect(removeFolder(library, "Otra")).toEqual(library);
  });
});
