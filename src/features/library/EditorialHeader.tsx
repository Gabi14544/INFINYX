import { Folder, Menu, X } from "lucide-react";
import type { ReactNode } from "react";
import ThemeToggle from "../../shared/components/ThemeToggle";
import { GROUP_ORDER, GROUPS, defaultSection, groupOf, type Group } from "./navigation";

type Props = {
  section: string;
  folder: string;
  folders: string[];
  showTools: boolean;
  pending: number;
  favorites: number;
  trashed: number;
  disabled: boolean;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  navigate: (section: string, folder?: string) => void;
  createFolder: () => void;
  toolbar: ReactNode;
};

export default function EditorialHeader({
  section,
  folder,
  folders,
  showTools,
  pending,
  favorites,
  trashed,
  disabled,
  mobileOpen,
  setMobileOpen,
  navigate,
  createFolder,
  toolbar,
}: Props) {
  const activeGroup = groupOf(section);
  const visibleGroups = GROUP_ORDER.filter((g) => g !== "Herramientas" || showTools);

  function goGroup(group: Group) {
    navigate(defaultSection(group));
  }

  function badgeFor(name: string): number | null {
    if (name === "Favoritos") return favorites;
    if (name === "Papelera" && trashed > 0) return trashed;
    if (name === "Bandeja de entrada" && pending > 0) return pending;
    return null;
  }

  return (
    <>
      <header className="bar editorial-bar">
        <div className="editorial-bar-inner">
          <div className="editorial-bar-top">
            <button
              type="button"
              className="menu-toggle"
              aria-label="Menú"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              <Menu size={18} />
            </button>
            <a className="brand" href="/">
              <img width="30" height="30" src="/favicon.svg" alt="" />
              <span>INFINYX</span>
            </a>
            <span className="editorial-badge">Bóveda personal</span>
            <div className="bar-right">
              <span className="editorial-status">
                <i className="editorial-dot" aria-hidden="true" />
                <span>Cifrado local activo</span>
              </span>
              <ThemeToggle />
              <div className="bar-desktop-actions">{toolbar}</div>
            </div>
          </div>
          <nav className="editorial-tabs" aria-label="Navegación principal">
            {visibleGroups.map((group) => (
              <button
                key={group}
                type="button"
                className="editorial-tab"
                aria-pressed={activeGroup === group}
                onClick={() => goGroup(group)}
              >
                <span>{group}</span>
                {group === "Herramientas" && pending > 0 && (
                  <span className="subnav-pill" aria-hidden="true">
                    {pending}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>
      </header>
      {mobileOpen && (
        <>
          <div className="drawer-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
          <aside className="editorial-drawer" aria-label="Menú de la bóveda">
            <div className="drawer-head">
              <span className="brand">
                <img width="26" height="26" src="/favicon.svg" alt="" />
                <span>INFINYX</span>
              </span>
              <button
                type="button"
                className="icon-action"
                aria-label="Cerrar menú"
                onClick={() => setMobileOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            {visibleGroups.map((group) => (
              <div key={group} className="drawer-group">
                <small>{group.toUpperCase()}</small>
                {GROUPS[group].map((name) => {
                  const count = badgeFor(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      className="drawer-link"
                      aria-pressed={section === name && !folder}
                      onClick={() => navigate(name)}
                    >
                      <span>{name}</span>
                      {count !== null && (
                        <span className="fav-count" aria-hidden="true">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="drawer-group">
              <small>CARPETAS</small>
              {folders.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="drawer-link"
                  aria-pressed={folder === name}
                  onClick={() => navigate("Documentos", name)}
                >
                  <Folder size={15} />
                  <span>{name}</span>
                </button>
              ))}
              <button type="button" className="drawer-link" disabled={disabled} onClick={createFolder}>
                <span>＋ Nueva carpeta</span>
              </button>
            </div>
            <div className="drawer-footer">{toolbar}</div>
          </aside>
        </>
      )}
    </>
  );
}
