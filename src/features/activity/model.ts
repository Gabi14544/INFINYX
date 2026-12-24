export type Entry = { id: string; action: string; created_at: string };
export type Filters = { action: string; day: string };
export const emptyFilters: Filters = { action: "", day: "" };
const sharingEvents = [
  ["SHARE_CREATED", "Acceso temporal creado"],
  ["SHARE_ACCESSED", "Acceso temporal verificado"],
  ["SHARE_FAILED", "Intento de acceso fallido"],
  ["SHARE_DOWNLOAD_AUTHORIZED", "Descarga compartida autorizada"],
  ["SHARE_UPLOAD", "Archivo recibido"],
  ["SHARE_RESOURCE_REMOVED", "Documento retirado del acceso"],
  ["SHARE_REVOKED", "Enlace revocado"],
  ["SHARE_EXPIRED", "Enlace vencido"],
  ["SHARE_ERROR", "Preparación interrumpida"],
  ["INBOX_ACCEPTED", "Archivo incorporado"],
  ["INBOX_REJECTED", "Archivo rechazado"],
  ["INBOX_EXPIRED", "Entrega vencida"],
] as const;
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
  ...sharingEvents.map(([key, label]) => ({
    key,
    label,
    category: label,
    color: "aqua",
    note: key.startsWith("INBOX") ? "Bandeja de entrada" : "Acceso temporal",
  })),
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
  return events.filter(
    (e) => (!action || e.action === action) && (!range || (e.created_at >= range[0] && e.created_at < range[1])),
  );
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
