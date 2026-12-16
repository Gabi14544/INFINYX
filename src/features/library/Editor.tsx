import { useState } from "react";
import Modal from "../../shared/components/Modal";
import { type Library, type Save, edit } from "./model";
import type { VaultDocument } from "../../shared/types";
export default function Editor({
  doc,
  library,
  save,
  close,
}: {
  doc: VaultDocument;
  library: Library;
  save: Save;
  close: () => void;
}) {
  const item = library.items[doc.id];
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  async function submit(next: Library) {
    if (busy) return;
    wait(true);
    const message = await save(next);
    wait(false);
    if (message) warn(message);
    else close();
  }
  return (
    <Modal title="Organizar" close={close} busy={busy}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void submit(
            edit(library, doc.id, {
              alias: String(data.get("alias")).trim(),
              tags: String(data.get("tags")),
              folder: String(data.get("folder")),
            }),
          );
        }}
      >
        <h2>Organizar documento</h2>
        <label>
          Nombre visible
          <input required name="alias" maxLength={180} defaultValue={doc.name} />
        </label>
        <p>El nombre de origen para subir versiones se conserva.</p>
        <label>
          Carpeta
          <select name="folder" defaultValue={item?.folder}>
            {["", ...library.folders].map((x) => (
              <option key={x} value={x}>
                {x || "Sin carpeta"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Etiquetas
          <input name="tags" maxLength={200} defaultValue={item?.tags} />
        </label>
        {error && <div role="alert">{error}</div>}
        <div className="tools">
          <button disabled={busy} className="primary">
            Guardar
          </button>
          <button
            disabled={busy}
            type="button"
            onClick={() => {
              void submit(edit(library, doc.id, { trashed: item?.trashed ? 0 : Date.now() }));
            }}
          >
            {item?.trashed ? "Restaurar" : "Mover a papelera"}
          </button>
          <button disabled={busy} type="button" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  );
}
