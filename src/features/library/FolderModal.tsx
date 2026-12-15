import { useState } from "react";
import { FolderPlus, LockKeyhole } from "lucide-react";
import Modal from "../../shared/components/Modal";
import { changeFolder, type Library, type Save } from "./model";

type Props = { library: Library; old: string; save: Save; close: () => void; done: (name: string) => void };
export default function FolderModal({ library, old, save, close, done }: Props) {
  const [name, setName] = useState(old);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const title = old ? "Renombrar carpeta" : "Nueva carpeta";
  async function submit() {
    if (busy) return;
    wait(true);
    try {
      const next = changeFolder(library, old, name);
      const message = await save(next);
      if (message) warn(message);
      else done(name.trim());
    } catch (e) {
      warn(e instanceof Error ? e.message : "Revisa el nombre.");
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title={title} close={close} busy={busy} className="panel folder-box">
      <h2 className="tools">
        <FolderPlus size={24} />
        {title}
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label>
          Nombre de la carpeta
          <input required maxLength={80} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="tools">
          <LockKeyhole size={15} />
          Organización privada <span>{name.length} / 80</span>
        </div>
        {error && <div role="alert">{error}</div>}
        <div className="tools">
          <button type="button" onClick={close} disabled={busy}>
            Cancelar
          </button>
          <button className="primary" disabled={busy || !name.trim() || name.trim() === old}>
            {busy ? "Guardando…" : old ? "Guardar cambios" : "Crear carpeta"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
