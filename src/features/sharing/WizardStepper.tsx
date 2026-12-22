import { Check } from "lucide-react";

const STEPS = ["Acceso", "Recursos", "Vigencia", "Confirmar"];

export default function WizardStepper({ step }: { step: number }) {
  return (
    <ol className="wiz-stepper" aria-label="Pasos del asistente">
      {STEPS.map((label, index) => {
        const number = index + 1;
        const done = number < step;
        const active = number === step;
        const state = done ? "is-done" : active ? "is-active" : "is-pending";
        return (
          <li key={label} className={"wiz-step " + state} aria-current={active ? "step" : undefined}>
            <span className="wiz-step-dot">{done ? <Check size={14} /> : number}</span>
            <span className="wiz-step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
