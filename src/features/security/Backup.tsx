import { useState } from "react";
import { zipSync, strToU8 } from "fflate";
import { sealBackup, restoreBackup } from "../../core/crypto/backup";
import { readVerified } from "../vault/stores/downloads";
import { activeVault, toVersionDescriptor } from "../vault/stores/vaultSession";
import { useVaultStore } from "../vault/stores/useVaultStore";
import { useDownloadAuthStore } from "../vault/stores/useDownloadAuthStore";
import DownloadAuthModal from "../vault/components/DownloadAuthModal";
import type { Library } from "../library/model";
import { sensitiveGeneration } from "../../shared/lib/sensitiveState";
async function exportCatalog(password: string, library: Library) {
  const docs = useVaultStore.getState().documents;
  if (!docs.length) throw Error("Catálogo vacío.");
  const { vaultKey, check } = activeVault();
  const files: Record<string, Uint8Array> = {};
  let bytes = 0;
  if (docs.length > 25) throw Error("Máximo 25 documentos por copia. Descarga las versiones individualmente.");
  for (const doc of docs) {
    const descriptor = toVersionDescriptor(doc);
    if (!descriptor) throw Error();
    check();
    const data = await readVerified(descriptor, vaultKey);
    bytes += data.byteLength;
    if (bytes > 100 * 1024 * 1024) throw Error("Límite de 100 MiB por copia.");
    files[doc.id + "/" + descriptor.fileName.replace(/[^\p{L}\p{N} ._-]/gu, "_").replace(/^\.+/, "_")] = new Uint8Array(data);
  }
  files["catalogo.json"] = strToU8(
    JSON.stringify({
      library,
      documents: docs.map((d) => ({ id: d.id, name: d.name, version: d.versionCount, hash: d.latestVersion?.sha256_hash })),
    }),
  );
  const zip = zipSync(files, { level: 0 });
  check();
  return sealBackup(new Uint8Array(zip).buffer, password);
}
export default function Backup({ library }: { library?: Library }) {
  const [busy, wait] = useState(false);
  const [auth, ask] = useState(false);
  const [status, notify] = useState("");
  return (
    <details className="panel">
      <summary>{library ? "Exportar copia cifrada" : "Abrir copia local"}</summary>
      <p>
        {library
          ? "Última versión de cada documento, incluidos los de la papelera. Hasta 25 documentos y 100 MiB. Usa una contraseña independiente."
          : "Obtendrás un ZIP sin cifrar. Hazlo solo en un equipo de confianza."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (library && !useDownloadAuthStore.getState().downloadSessionPassword) {
            ask(true);
            return;
          }
          const generation = sensitiveGeneration();
          const data = new FormData(e.currentTarget);
          const pass = String(data.get("backup"));
          const file = data.get("archive") as File;
          wait(true);
          notify("Procesando…");
          try {
            if (!library && file.size > 110 * 1024 * 1024) throw Error();
            const blob = library ? await exportCatalog(pass, library) : new Blob([await restoreBackup(await file.arrayBuffer(), pass)]);
            if (generation !== sensitiveGeneration()) return;
            const link = document.createElement("a");
            link.href = URL.createObjectURL(blob);
            link.download = library ? "infinyx.ivx" : "documentos.zip";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            notify("Descarga solicitada. Verifica el contenido antes de borrar los originales.");
          } catch (e) {
            notify(library && e instanceof Error && e.message ? e.message : "Revisa el archivo y la contraseña de la copia.");
          } finally {
            wait(false);
          }
        }}
      >
        {!library && <input required type="file" aria-label="Archivo cifrado" name="archive" accept=".ivx" />}
        <label>
          Contraseña de la copia
          <input required type="password" name="backup" minLength={15} maxLength={1024} autoComplete="off" />
        </label>
        <button disabled={busy}>{library ? "Exportar" : "Descifrar ZIP"}</button>
        <p role="status">{status}</p>
      </form>
      {auth && (
        <DownloadAuthModal
          open
          onClose={() => ask(false)}
          onAuthenticated={() => {
            ask(false);
            notify("Autorización confirmada. Pulsa Exportar.");
          }}
        />
      )}
    </details>
  );
}
