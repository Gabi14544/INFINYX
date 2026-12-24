import type { VaultDocument } from "../../shared/types";
import { encryptBuffer, decryptBuffer, bufferToBase64, base64ToBuffer } from "../../core/crypto/vaultCrypto";
type Entry = { alias?: string; folder?: string; tags?: string; star?: boolean; trashed?: number };
export type Library = { folders: string[]; items: Record<string, Entry> };
export const empty: Library = { folders: [], items: {} };
export const tools=["Comparar documentos","Acceso temporal","Bandeja de entrada"];
export const sections = ["Documentos", "Favoritos", "Recientes", "Papelera", "Resumen", "Actividad", "Seguridad", "Ajustes"];
export const defaults = {
  section: "Documentos",
  folder: "",
  q: "",
  type: "",
  min: "",
  since: "",
  versions: "",
  order: "Fecha",
  ascending: false,
};
export type Filters = typeof defaults;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function validateEntry(value: unknown): Entry {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Catálogo inválido");
  const raw = value as Record<string, unknown>;
  const entry: Entry = {};
  if (raw.alias !== undefined) {
    if (typeof raw.alias !== "string" || raw.alias.length > 255) throw Error("Catálogo inválido");
    entry.alias = raw.alias;
  }
  if (raw.folder !== undefined) {
    if (typeof raw.folder !== "string" || raw.folder.length > 80) throw Error("Catálogo inválido");
    entry.folder = raw.folder;
  }
  if (raw.tags !== undefined) {
    if (typeof raw.tags !== "string" || raw.tags.length > 512) throw Error("Catálogo inválido");
    entry.tags = raw.tags;
  }
  if (raw.star !== undefined) {
    if (typeof raw.star !== "boolean") throw Error("Catálogo inválido");
    entry.star = raw.star;
  }
  if (raw.trashed !== undefined) {
    if (typeof raw.trashed !== "number" || !Number.isFinite(raw.trashed) || raw.trashed < 0) throw Error("Catálogo inválido");
    entry.trashed = raw.trashed;
  }
  return entry;
}

export function validateLibrary(value: unknown): Library {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Catálogo inválido");
  const raw = value as Record<string, unknown>;
  if (!Array.isArray(raw.folders) || raw.folders.length > 500) throw Error("Catálogo inválido");
  const seen = new Set<string>();
  const folders: string[] = [];
  for (const folder of raw.folders) {
    if (typeof folder !== "string" || !folder.trim() || folder.length > 80 || seen.has(folder)) throw Error("Catálogo inválido");
    seen.add(folder);
    folders.push(folder);
  }
  if (!raw.items || typeof raw.items !== "object" || Array.isArray(raw.items)) throw Error("Catálogo inválido");
  const items = Object.create(null) as Record<string, Entry>;
  for (const [key, entry] of Object.entries(raw.items as Record<string, unknown>)) {
    if (!key || key.length > 128 || FORBIDDEN_KEYS.has(key)) throw Error("Catálogo inválido");
    items[key] = validateEntry(entry);
  }
  return { folders, items };
}

export function edit(lib: Library, id: string, patch: Entry): Library {
  return { ...lib, items: { ...lib.items, [id]: { ...lib.items[id], ...patch } } };
}
export function changeFolder(lib: Library, old: string, name: string) {
  name = name.trim();
  if (!name || name.length > 80 || lib.folders.includes(name)) throw Error("Elige una carpeta única de hasta 80 caracteres.");
  const items = { ...lib.items };
  if (old) for (const [id, item] of Object.entries(items)) if (item.folder === old) items[id] = { ...item, folder: name };
  return { items, folders: [...lib.folders.filter((x) => x !== old), name].sort() };
}
export function removeFolder(lib: Library, name: string): Library {
  const items: Library["items"] = {};
  for (const [id, item] of Object.entries(lib.items)) {
    if (item.folder === name) {
      const rest = { ...item };
      delete rest.folder;
      items[id] = rest;
    } else {
      items[id] = item;
    }
  }
  return { folders: lib.folders.filter((f) => f !== name), items };
}
export function size(doc: VaultDocument) {
  return doc.latestVersion?.file_size ?? 0;
}
export function selectDocs(docs: VaultDocument[], lib: Library, f: Filters) {
  const result = docs.flatMap((doc) => {
    const m = lib.items[doc.id] ?? {};
    if (!!m.trashed !== (f.section === "Papelera") || (f.section === "Favoritos" && !m.star) || (f.folder && m.folder !== f.folder))
      return [];
    if ((f.versions === "one" && doc.versionCount !== 1) || (f.versions === "multi" && doc.versionCount < 2)) return [];
    const name = m.alias || doc.name;
    const text = [name, m.tags, m.folder, doc.latestVersion?.sha256_hash].join(" ").toLowerCase();
    if (
      !text.includes(f.q.trim().toLowerCase()) ||
      (f.type && !doc.mimeType?.includes(f.type)) ||
      size(doc) < Number(f.min) * 1024 ||
      doc.updatedAt.slice(0, 10) < f.since
    )
      return [];
    return [{ ...doc, name }];
  });
  const byDate = (a: VaultDocument, b: VaultDocument) => a.updatedAt.localeCompare(b.updatedAt);
  const recent = f.section === "Recientes" ? result.sort(byDate).reverse().slice(0, 20) : result;
  return recent.sort((a, b) => {
    const diff = f.order === "Nombre" ? a.name.localeCompare(b.name) : f.order === "Tamaño" ? size(a) - size(b) : byDate(a, b);
    return f.ascending ? diff : -diff;
  });
}
function context(userId: string, versionNumber: number) {
  return { userId, documentId: "library-v3", versionNumber };
}
export async function sealLibrary(lib: Library, key: CryptoKey, user: string, revision: number) {
  const valid = validateLibrary(lib);
  const data = new TextEncoder().encode(JSON.stringify(valid));
  const { iv, cipherBuffer } = await encryptBuffer(data.buffer, key, context(user, revision));
  return iv + ":" + bufferToBase64(cipherBuffer);
}
export async function openLibrary(value: string, key: CryptoKey, user: string, revision: number): Promise<Library> {
  const [iv, data] = value.split(":");
  if (!iv || !data) throw Error("Catálogo inválido");
  const plain = await decryptBuffer(base64ToBuffer(data), key, iv, context(user, revision));
  return validateLibrary(JSON.parse(new TextDecoder().decode(plain)));
}
export type Save = (next: Library, optimistic?: boolean) => Promise<string>;
