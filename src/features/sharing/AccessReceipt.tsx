import { ShieldCheck } from "lucide-react";
import { CopyText } from "../comparison/Comparison";
import { formatDateTime } from "../vault/utils/formatters";
import type { Receipt } from "./prepare";
export default function AccessReceipt({ receipt, demo, finish }: { receipt: Receipt; demo: boolean; finish: () => void }) {
  return (
    <div className="panel flow receipt">
      <ShieldCheck size={34} />
      <h2>{demo ? "Simulación terminada" : "Acceso temporal creado"}</h2>
      <p>
        {demo
          ? "Ejemplo sin validez externa."
          : "Guardá estos datos ahora. Se muestran una sola vez. Enviá el código por otro canal."}
      </p>
      <small>Enlace privado</small>
      <code>{receipt.href}</code>
      {!demo && <CopyText label="Copiar enlace" value={receipt.href} />}
      <small>Código de seguridad</small>
      <code className="pin">{receipt.code}</code>
      {!demo && <CopyText label="Copiar código" value={receipt.code} />}
      <p>Vence el {formatDateTime(receipt.expires)}</p>
      <button className="primary" onClick={finish}>
        Finalizar
      </button>
    </div>
  );
}
