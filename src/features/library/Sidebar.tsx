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
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { sections, tools } from "./model";
const icons = [Files, Star, Clock, Trash2, ChartPie, Activity, Shield, Settings];
type Props = {
  showTools: boolean;
  pending: number;
  collapsed: boolean;
  mobileOpen?: boolean;
  closeMobile?: () => void;
  toolbar?: ReactNode;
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
  mobileOpen = false,
  closeMobile,
  toolbar,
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
          <span>{s}</span>
          {count !== null && (
            <span className="fav-count" aria-hidden="true">
              {count}
            </span>
          )}
        </button>
      );
    });
  return (
    <>
      {mobileOpen && <div className="drawer-backdrop" onClick={closeMobile} aria-hidden="true" />}
      <aside className={mobileOpen ? "rail drawer-open" : "rail"} hidden={collapsed && !mobileOpen}>
        <div className="drawer-head">
          <span className="brand">
            <img width="26" src="/favicon.svg" alt="" /> INFINYX
          </span>
          <button type="button" className="icon-action" aria-label="Cerrar menú" onClick={closeMobile}>
            <X size={18} />
          </button>
        </div>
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
        <div className="rail-folders ix-scroll">
          {folders.map((x) => (
            <button key={x} aria-pressed={folder === x} onClick={() => navigate("Documentos", x)}>
              <Folder size={17} />
              <span>{x}</span>
            </button>
          ))}
        </div>
        <button disabled={disabled} onClick={create}>
          ＋ Nueva carpeta
        </button>
        {mobileOpen && toolbar && <div className="drawer-footer">{toolbar}</div>}
      </aside>
    </>
  );
}
