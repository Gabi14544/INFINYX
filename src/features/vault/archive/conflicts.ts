import type { PackagedUpload } from "./packageUpload";
import { computeSHA256 } from "../../../core/crypto/vaultCrypto";
import type { VaultDocument } from "../../../shared/types";
export async function confirmUpload(item: PackagedUpload, docs: VaultDocument[], signal: AbortSignal) {
  signal.throwIfAborted();
  const existing = docs.find((d) => d.name === item.logicalName && !!d.folder === !!item.folder);
  const similar = docs.filter((d) => d.latestVersion?.file_size === item.file.size);
  if (similar.length) {
    const hash = await computeSHA256(await item.file.arrayBuffer());
    signal.throwIfAborted();
    if (similar.some((d) => d.latestVersion?.sha256_hash === hash) && !confirm("Este contenido ya existe. ¿Guardar otra copia?"))
      throw Error("Copia cancelada.");
  }
  if (!existing) return item;
  if (existing.versionCount < 3 && confirm("Este nombre ya existe. Acepta para crear una versión o cancela para elegir otro nombre."))
    return item;
  const name = prompt("Nombre para conservar ambos documentos", item.logicalName + " (2)")?.trim();
  if (!name || docs.some((d) => d.name === name) || /[\\/]/.test(name)) throw Error("Elige un nombre nuevo y válido.");
  return { ...item, logicalName: name };
}
