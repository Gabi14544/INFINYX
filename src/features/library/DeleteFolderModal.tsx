import { useState, useRef, useEffect } from "react";
import { removeFolder, type Library, type Save } from "./model";

export default function DeleteFolderModal({
  folder,
  library,
  save,
  close,
  done,
}: {
  folder: string;
  library: Library;
  save: Save;
  close: () => void;
  done: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  async function confirmDelete() {
    if (busy) return;
    setBusy(true);
    setError("");
    const err = await save(removeFolder(library, folder));
    setBusy(false);
    if (err) setError(err);
    else done();
  }

  return (
    <dialog
      ref={ref}
      className="panel folder-box"
      aria-labelledby="delete-folder-title"
      onCancel={(e) => {
        if (busy) e.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <h2 id="delete-folder-title">Eliminar carpeta</h2>
      <p>
        ¿Eliminar la carpeta «{folder}»? Solo se quitará la carpeta; los documentos seguirán intactos en Documentos.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="tools folder-delete-actions">
        <button type="button" disabled={busy} onClick={close}>
          Cancelar
        </button>
        <button type="button" className="danger-btn" disabled={busy} onClick={() => void confirmDelete()}>
          {busy ? "Eliminando…" : "Eliminar carpeta"}
        </button>
      </div>
    </dialog>
  );
}
