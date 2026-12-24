import { tools } from "./model";

export type Group = "Biblioteca" | "Herramientas" | "Administración";

export const GROUPS: Record<Group, readonly string[]> = {
  Biblioteca: ["Documentos", "Favoritos", "Recientes", "Papelera"],
  Herramientas: tools,
  Administración: ["Resumen", "Actividad", "Seguridad", "Ajustes"],
};

export const GROUP_ORDER: readonly Group[] = ["Biblioteca", "Herramientas", "Administración"];

export function groupOf(section: string): Group {
  if (tools.includes(section)) return "Herramientas";
  if (GROUPS.Administración.includes(section)) return "Administración";
  return "Biblioteca";
}

export function defaultSection(group: Group): string {
  return GROUPS[group][0]!;
}
