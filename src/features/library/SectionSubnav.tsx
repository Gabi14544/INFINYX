import { GROUPS, groupOf } from "./navigation";

type Props = {
  section: string;
  folder: string;
  favorites: number;
  trashed: number;
  pending: number;
  navigate: (section: string, folder?: string) => void;
};

export default function SectionSubnav({ section, folder, favorites, trashed, pending, navigate }: Props) {
  const group = groupOf(section);
  const items = GROUPS[group];

  function countFor(name: string): number | null {
    if (name === "Favoritos") return favorites;
    if (name === "Papelera" && trashed > 0) return trashed;
    if (name === "Bandeja de entrada" && pending > 0) return pending;
    return null;
  }

  return (
    <nav className="subnav" aria-label={`Secciones de ${group}`}>
      {items.map((name) => {
        const count = countFor(name);
        const pressed = section === name && !folder;
        return (
          <button
            key={name}
            type="button"
            className="subnav-tab"
            aria-pressed={pressed}
            onClick={() => navigate(name)}
          >
            <span>{name}</span>
            {count !== null && (
              <span className="subnav-pill" aria-hidden="true">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
