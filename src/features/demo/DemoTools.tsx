import { useEffect, useState } from "react";
import { selectDocs, defaults, type Library } from "../library/model";
import type { VaultDocument } from "../../shared/types";
import { versions, type Version } from "../comparison/model";
import Comparison from "../comparison/Comparison";
import Wizard from "../sharing/Wizard";
export default function DemoTools({ docs, library, section }: { docs: VaultDocument[]; library: Library; section: string }) {
  const [rows, set] = useState<Version[]>([]);
  const [index, reset] = useState(0);
  useEffect(() => {
    let current = true;
    void versions(selectDocs(docs, library, defaults)).then((result) => {
      if (current) set(result);
    });
    return () => { current = false; };
  }, [docs, library]);
  return (
    <div className="exchange">
      <small>Simulación local · Datos ficticios · Sin enlaces reales</small>
      {section === "Comparar documentos" ? (
        <Comparison rows={rows} />
      ) : section === "Acceso temporal" ? (
        <Wizard demo rows={rows} key={index} revision={0} finish={() => reset(index + 1)} />
      ) : (
        <div className="panel">
          <h2>Entrega de ejemplo</h2>
          <p>Factura.pdf · 1,2 MB · Pendiente de revisión</p>
        </div>
      )}
    </div>
  );
}
