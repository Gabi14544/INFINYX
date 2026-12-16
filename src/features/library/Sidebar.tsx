import { Star, Folder, Clock, Trash2, Shield, Settings, Files, Activity, ChartPie } from "lucide-react";
import { sections } from "./model";
const icons = [Files, Star, Clock, Trash2, ChartPie, Activity, Shield, Settings];
type Props = {
  collapsed: boolean;
  favorites: number;
  folder: string;
  section: string;
  navigate: (section: string, folder?: string) => void;
  disabled: boolean;
  folders: string[];
  create: () => void;
};
export default function Sidebar({ collapsed, favorites, folder, section, navigate, disabled, folders, create }: Props) {
  return (
    <aside className="rail" hidden={collapsed}>
      <small>BIBLIOTECA</small>
      {sections.map((s, i) => {
        const Icon = icons[i]!;
        return (
          <button key={s} aria-pressed={section === s && !folder} onClick={() => navigate(s)}>
            <Icon size={17} />
            {s}
            {s === "Favoritos" && (
              <span className="fav-count" aria-hidden="true">
                {favorites}
              </span>
            )}
          </button>
        );
      })}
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
