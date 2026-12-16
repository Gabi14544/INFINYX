import {
  Star,
  Folder,
  Clock,
  Trash2,
  Shield,
  Settings,
  Files,
  Activity,
  ChartPie,
  Fingerprint,
  Link2,
  Inbox,
} from "lucide-react";
import { sections, tools } from "./model";
const icons = [Files, Star, Clock, Trash2, ChartPie, Activity, Shield, Settings];
type Props = {
  showTools: boolean;
  pending: number;
  collapsed: boolean;
  favorites: number;
  folder: string;
  section: string;
  navigate: (section: string, folder?: string) => void;
  disabled: boolean;
  folders: string[];
  create: () => void;
};
export default function Sidebar({
  showTools,
  pending,
  collapsed,
  favorites,
  folder,
  section,
  navigate,
  disabled,
  folders,
  create,
}: Props) {
  const group = (names: string[], symbols: typeof icons) =>
    names.map((s, i) => {
      const Icon = symbols[i]!;
      const count = s === "Favoritos" ? favorites : s === "Bandeja de entrada" && pending ? pending : null;
      return (
        <button key={s} aria-pressed={section === s && !folder} onClick={() => navigate(s)}>
          <Icon size={17} />
          {s}
          {count !== null && (
            <span className="fav-count" aria-hidden="true">
              {count}
            </span>
          )}
        </button>
      );
    });
  return (
    <aside className="rail" hidden={collapsed}>
      <small>BIBLIOTECA</small>
      {group(sections.slice(0, 4), icons)}
      {showTools && (
        <>
          <small>HERRAMIENTAS</small>
          {group(tools, [Fingerprint, Link2, Inbox])}
        </>
      )}
      <small>ADMINISTRACIÓN</small>
      {group(sections.slice(4), icons.slice(4))}
      <small>CARPETAS</small>
      {folders.map((x) => (
        <button key={x} aria-pressed={folder === x} onClick={() => navigate("Documentos", x)}>
          <Folder size={17} />
          {x}
        </button>
      ))}
      <button disabled={disabled} onClick={create}>
        ＋ Nueva carpeta
      </button>
    </aside>
  );
}
