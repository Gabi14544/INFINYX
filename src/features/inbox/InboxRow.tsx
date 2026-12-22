import { useState, useEffect } from "react";
import { FileText } from "lucide-react";
import { decryptFile, safeName, unpack, type SharedFile } from "../../core/crypto/sharing/content";
import { receiverKey } from "../../core/crypto/sharing/keys";
import { activeVault } from "../vault/stores/vaultSession";
import { useVaultStore } from "../vault/stores/useVaultStore";
import { edit, type Library, type Save } from "../library/model";
import { manage, type Delivery, type Overview } from "../sharing/owner";
import { reason } from "../sharing/api";
import { formatSize, formatDateTime } from "../vault/utils/formatters";

export type InboxEntryProps = { d: Delivery; data: Overview; library: Library; save: Save; refresh: () => void };

async function inspect(d: Delivery) {
  const { vaultKey, check } = activeVault();
  const key = await receiverKey(vaultKey, d);
  const info = await unpack(key, d.link, d);
  check();
  return { key, info };
}

export default function InboxRow({ d, data, library, save, refresh }: InboxEntryProps) {
  const [file, set] = useState<SharedFile>();
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const [custom, rename] = useState<string>();
  const name = custom ?? file?.name ?? "";
  const [folder, move] = useState("");
  const [accepted, finish] = useState("");

  useEffect(() => {
    let current = true;
    void inspect(d)
      .then(({ info }) => {
        if (current) set(info);
      })
      .catch(() => {
        if (current) warn("No se pudieron autenticar los metadatos. Podés rechazar esta entrega.");
      });
    return () => {
      current = false;
    };
  }, [d]);

  async function decide(accept: boolean) {
    if (busy) return;
    const args = { link: d.link, item: d.id };
    wait(true);
    warn("");
    try {
      if (!accept) {
        if (!confirm("¿Rechazar y eliminar la entrega?")) return;
        await manage("reject", args);
      } else {
        const { check, vaultKey } = activeVault();
        const target = safeName(name);
        const { key, info } = await inspect(d);
        const body = await manage<ArrayBuffer>("receive", args, { size: d.size });
        const bytes = await decryptFile(key, info, body);
        try {
          check();
          const store = useVaultStore.getState();
          const existing = store.documents.find((doc) => doc.name === target && !doc.folder);
          if (existing) {
            if (library.items[existing.id]?.trashed || existing.versionCount >= 3)
              throw Error("El documento está en la papelera o ya tiene tres versiones. Elegí otro nombre.");
            if (!confirm("Ya existe " + target + ". ¿Crear la versión " + (existing.versionCount + 1) + "?")) return;
          }
          const id = await store.uploadDocument(
            new File([bytes], target, { type: "application/octet-stream" }),
            vaultKey,
            target,
            undefined,
            undefined,
            d.id,
          );
          check();
          if (!id) throw Error("No se confirmó la incorporación. Actualizá la bandeja antes de reintentar.");
          if (folder && (await save(edit(library, id, { folder })))) {
            finish("Archivo incorporado. Asigná la carpeta desde Documentos.");
            return;
          }
        } finally {
          new Uint8Array(bytes).fill(0);
        }
      }
      refresh();
    } catch (e) {
      warn(reason(e));
    } finally {
      wait(false);
    }
  }

  if (accepted) {
    return (
      <div className="inbox-row" role="status">
        {accepted} <button onClick={refresh}>Actualizar</button>
      </div>
    );
  }

  const originTitle = data.links.find((l) => l.id === d.link)?.title;
  return (
    <article className="inbox-row">
      <div className="inbox-row-head">
        <span className="doc-file-icon" aria-hidden="true">
          <FileText size={15} />
        </span>
        <div className="inbox-meta">
          <strong>{file?.name || "Entrega cifrada"}</strong>
          <small>
            {originTitle ? `${originTitle} · ` : ""}
            {formatSize(d.size)} · Recibido {formatDateTime(d.delivered)} · Vence {formatDateTime(d.expires)}
          </small>
        </div>
        <span className="pill inbox-pill">Pendiente</span>
      </div>
      {file && (
        <div className="inbox-fields">
          <label>
            Nombre de destino
            <input value={name} maxLength={1024} disabled={busy} onChange={(e) => rename(e.target.value)} />
          </label>
          <label>
            Carpeta de destino
            <select disabled={busy} value={folder} onChange={(e) => move(e.target.value)}>
              <option value="">Predeterminada</option>
              {library.folders.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <div className="inbox-actions">
            <button disabled={!name.trim() || busy || !file} className="primary" onClick={() => void decide(true)}>
              Aceptar en la bóveda
            </button>
            <button disabled={busy} className="danger-btn" onClick={() => void decide(false)}>
              Rechazar
            </button>
          </div>
        </div>
      )}
      {!file && (
        <div className="inbox-actions">
          <button disabled={busy} className="danger-btn" onClick={() => void decide(false)}>
            Rechazar
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </article>
  );
}
