import { useEffect, useRef } from "react";
import { type Library, edit } from "./model";
import type { VaultDocument } from "../../shared/types";
export default function Editor({
  doc,
  library,
  save,
  close,
}: {
  doc: VaultDocument;
  library: Library;
  save: (l: Library) => void;
  close: () => void;
}) {
  const item = library.items[doc.id];
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} className="panel" aria-label="Organizar" onCancel={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          save(
            edit(library, doc.id, {
              alias: String(data.get("alias")).trim(),
              tags: String(data.get("tags")),
              folder: String(data.get("folder")),
            }),
          );
          close();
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
        <div className="tools">
          <button className="primary">Guardar</button>
          <button
            type="button"
            onClick={() => {
              save(edit(library, doc.id, { trashed: item?.trashed ? 0 : Date.now() }));
              close();
            }}
          >
            {item?.trashed ? "Restaurar" : "Mover a papelera"}
          </button>
          <button type="button" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  );
}
