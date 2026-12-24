import DemoTools from "./DemoTools";
import { tools, type Library, empty } from "../library/model";
import Activity, { pageSize, type FetchEvents } from "../activity/Activity";
import { filterLocal, type Entry } from "../activity/model";
import { useState, useCallback } from "react";
import { Folder } from "lucide-react";
import Workspace from "../library/Workspace";
import type { VaultDocument } from "../../shared/types";
import { formatSize } from "../vault/utils/formatters";

const names = ["Contrato de diseño.pdf", "Atlas del océano.jpg", "Notas de la reunión.txt", "Informe trimestral.pdf"];
function sample(name: string, i: number): VaultDocument {
  const date = new Date(Date.now() - 86400000 * i).toISOString();
  return {
    id: String(i),
    name,
    createdAt: date,
    updatedAt: date,
    versionCount: 1 + (i % 3),
    mimeType: name.endsWith("pdf") ? "application/pdf" : name.endsWith("jpg") ? "image/jpeg" : "text/plain",
    latestVersion: { file_size: (i + 1) * 176854, sha256_hash: "simulado" } as VaultDocument["latestVersion"],
  };
}
const start: Library = {
  ...empty,
  folders: ["Estudio", "Personal"],
  items: { "0": { star: true, folder: "Estudio" }, "1": { folder: "Personal" } },
};
function extInfo(name: string): [string, string] {
  const ext = name.split(".").pop()?.toUpperCase() ?? "DOC";
  if (ext === "PDF") return ["pdf", "PDF"];
  if (ext === "JPG" || ext === "JPEG" || ext === "PNG") return ["img", ext];
  return ["txt", ext];
}

export default function Demo() {
  const [lib, save] = useState<Library>(start);
  const [docs, update] = useState(() => names.map(sample));
  const [events, log] = useState<Entry[]>(() =>
    ["UPLOAD", "DOWNLOAD_AUTHORIZED", "DELETE", "UPLOAD"].map((action, i) => ({
      id: String(i),
      action,
      created_at: new Date(Date.now() - i * 36000000).toISOString(),
    })),
  );
  const load = useCallback<FetchEvents>(
    async (filters, offset) => filterLocal(events, filters).slice(offset, offset + pageSize + 1),
    [events],
  );
  const [failure, fail] = useState(false);
  const [busy, wait] = useState(false);
  function add() {
    wait(true);
    setTimeout(() => {
      wait(false);
      if (failure) return;
      update([...docs, sample("Proyecto " + (docs.length + 1) + ".pdf", docs.length)]);
      log((prev) => [{ id: crypto.randomUUID(), action: "UPLOAD", created_at: new Date().toISOString() }, ...prev]);
    }, 450);
  }
  return (
    <Workspace
      demo
      docs={docs}
      library={lib}
      save={async (v) => {
        save(v);
        return "";
      }}
      toolbar={
        <>
          <small>DEMO LOCAL</small>
          <button onClick={() => location.reload()}>Restablecer</button>
          <a href="/acceso">Acceder →</a>
        </>
      }
      actions={
        <button className="primary" disabled={busy} onClick={add}>
          {busy ? "Preparando…" : "＋ Añadir ejemplo"}
        </button>
      }
      notice={
        <div className="panel tools">
          Datos ficticios en memoria · Sin conexión a Supabase
          <button aria-pressed={failure} onClick={() => fail(!failure)}>
            {failure ? "Reconectar" : "Simular error"}
          </button>
          {failure && <span role="alert">Conexión simulada interrumpida</span>}
        </div>
      }
      extra={(s) =>
        tools.includes(s) ? (
          <DemoTools section={s} docs={docs} library={lib} />
        ) : s === "Actividad" ? (
          <>
            <p>Eventos simulados · Demo local</p>
            <Activity load={load} />
          </>
        ) : ["Ajustes", "Seguridad"].includes(s) ? (
          <div className="panel">
            Las preferencias de seguridad requieren una cuenta. <a href="/seguridad">Ver guía →</a>
          </div>
        ) : null
      }
      row={(d, itemTools) => (
        <tr key={d.id} data-doc-item>
          <td>◇</td>
          <td>{d.name}</td>
          <td>v{d.versionCount}</td>
          <td>Simulado</td>
          <td>{formatSize(d.latestVersion!.file_size)}</td>
          <td>{d.updatedAt.slice(0, 10)}</td>
          <td>
            <div className="tools">{itemTools}</div>
          </td>
        </tr>
      )}
      card={(d, itemTools) => {
        const [kind, label] = extInfo(d.name);
        const entry = lib.items[d.id];
        return (
          <article key={d.id} className="doc-card" data-doc-item data-ext={kind}>
            <div className="doc-card-thumb">
              <div className="doc-card-sheet" aria-hidden="true">
                <div className="doc-card-lines"><i /><i /><i /></div>
                <span className="doc-card-ext">{label}</span>
              </div>
              <span className="doc-card-version">v{d.versionCount}</span>
            </div>
            <div className="doc-card-body">
              {entry?.folder && (
                <span className="doc-card-folder"><Folder size={12} /><span>{entry.folder}</span></span>
              )}
              <h3 className="doc-card-title">{entry?.alias || d.name}</h3>
              <div className="doc-card-meta">
                <span>{formatSize(d.latestVersion!.file_size)}</span>
                <span>{d.updatedAt.slice(0, 10)}</span>
              </div>
            </div>
            <div className="doc-card-actions">{itemTools}</div>
          </article>
        );
      }}
    />
  );
}
