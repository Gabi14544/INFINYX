import { useState, useEffect } from "react";
import { activeVault } from "../vault/stores/vaultSession";
import type { VaultDocument } from "../../shared/types";
import { selectDocs, defaults, type Library, type Save } from "../library/model";
import { versions, type Version } from "../comparison/model";
import Comparison from "../comparison/Comparison";
import Sharing from "./Sharing";
import Inbox from "../inbox/Inbox";
import { useOverview } from "./useOverview";
type Props = {
  section: string;
  docs: VaultDocument[];
  library: Library;
  save: Save;
  revision: number | null;
  state: ReturnType<typeof useOverview>;
};
export default function Tools({ section, docs, library, save, revision, state }: Props) {
  const [loaded, set] = useState<{ docs: VaultDocument[]; library: Library; rows: Version[] }>();
  const rows = loaded?.docs === docs && loaded.library === library ? loaded.rows : undefined;
  const { data, refresh, error } = state;
  const inbox = section === "Bandeja de entrada";
  useEffect(() => {
    let current = true;

    if (revision !== null && !inbox)
      void versions(selectDocs(docs, library, defaults), activeVault())
        .then((v) => {
          if (current) set({ docs, library, rows: v });
        })
        .catch(() => {
          if (current) set({ docs, library, rows: [] });
        });
    return () => {
      current = false;
    };
  }, [docs, library, revision, inbox]);
  if (revision === null) return <p role="alert">Sincronizá la biblioteca desde Documentos antes de continuar.</p>;
  if (!rows && !inbox) return <p role="status">Leyendo versiones…</p>;
  if (section === "Comparar documentos") return <Comparison rows={rows ?? []} />;
  return (
    <div className="exchange">
      {error && (
        <p role="alert">
          {error} <button onClick={refresh}>Reintentar</button>
        </p>
      )}
      {!data ? (
        !error && <p role="status">Consultando accesos…</p>
      ) : section === "Acceso temporal" ? (
        <Sharing rows={rows ?? []} {...{ revision, data, refresh }} />
      ) : (
        <Inbox {...{ data, library, save, refresh }} />
      )}
    </div>
  );
}
