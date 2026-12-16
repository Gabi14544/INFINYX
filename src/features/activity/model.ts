export type Entry = { id: string; action: string; created_at: string };
export type Filters = { action: string; day: string };
export const emptyFilters: Filters = { action: "", day: "" };
export const actions = [
  { key: "UPLOAD", label: "Documento protegido", category: "Subidas", note: "Versión guardada en la bóveda", color: "green" },
  {
    key: "DOWNLOAD_AUTHORIZED",
    label: "Descarga autorizada",
    category: "Autorizaciones",
    note: "Acceso temporal concedido",
    color: "aqua",
  },
  {
    key: "DELETE",
    label: "Documento eliminado",
    category: "Eliminaciones",
    note: "Eliminación definitiva de sus versiones",
    color: "red",
  },
];
export function describe(action: string) {
  return (
    actions.find((a) => a.key === action) ?? {
      key: "OTHER",
      label: "Actividad de la bóveda",
      note: "Evento registrado",
      color: "soft",
      category: "Otros",
    }
  );
}
export function bounds(day: string) {
  const start = new Date(day + "T00:00:00");
  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  return [start.toISOString(), end.toISOString()] as const;
}
export function filterLocal(events: Entry[], { action, day }: Filters) {
  const range = day && bounds(day);
  return events.filter((e) => (!action || e.action === action) && (!range || (e.created_at >= range[0] && e.created_at < range[1])));
}
export function groupDays(events: Entry[], now = new Date()) {
  const groups = new Map<string, Entry[]>();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  for (const e of events) {
    const date = new Date(e.created_at);
    const key = date.toDateString();
    const prefix = key === now.toDateString() ? "Hoy · " : key === yesterday.toDateString() ? "Ayer · " : "";
    const label = prefix + date.toLocaleDateString("es-ES", { dateStyle: "long" });
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(e);
  }
  return Array.from(groups);
}
