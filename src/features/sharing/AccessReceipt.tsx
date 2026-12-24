import { CheckCircle2, LockKeyhole } from "lucide-react";
import { CopyText } from "../comparison/Comparison";
import { formatDateTime } from "../vault/utils/formatters";
import type { Receipt } from "./prepare";

export default function AccessReceipt({ receipt, demo, finish }: { receipt: Receipt; demo: boolean; finish: () => void }) {
  return (
    <div className="panel flow receipt receipt-card">
      <div className="receipt-head">
        <span className="receipt-badge" aria-hidden="true">
          <CheckCircle2 size={24} />
        </span>
        <div>
          <h2>{demo ? "Simulación terminada" : "Acceso temporal creado"}</h2>
          <p>
            {demo
              ? "Ejemplo sin validez externa."
              : "Guardá estos datos ahora. Se muestran una sola vez."}
          </p>
        </div>
      </div>

      <div className="receipt-field">
        <small>Enlace privado</small>
        <div className="receipt-copy-row">
          <code>{receipt.href}</code>
          {!demo && <CopyText label="Copiar enlace" value={receipt.href} />}
        </div>
      </div>

      <div className="receipt-field">
        <small>Código de seguridad</small>
        <div className="receipt-copy-row">
          <code className="pin">{receipt.code}</code>
          {!demo && <CopyText label="Copiar código" value={receipt.code} />}
        </div>
      </div>

      <p className="receipt-note">
        <LockKeyhole size={15} aria-hidden="true" />
        Enviá el enlace y el código por canales distintos. Vence el {formatDateTime(receipt.expires)}.
      </p>

      <div className="tools">
        <button className="primary" onClick={finish}>
          Finalizar
        </button>
      </div>
    </div>
  );
}
