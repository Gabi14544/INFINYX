import { Star, Ellipsis } from "lucide-react";
import type { VaultDocument } from "../../shared/types";
import { edit, type Library, type Save } from "./model";

type Props = { doc: VaultDocument; library: Library; save: Save; disabled: boolean; open: () => void };
export default function LibraryTools({ doc, library, save, disabled, open }: Props) {
  const star = !!library.items[doc.id]?.star;
  return (
    <>
      <button
        className="icon-action favorite"
        aria-label={"Favorito " + doc.name}
        aria-pressed={star}
        disabled={disabled}
        title={star ? "Quitar de favoritos" : "Añadir a favoritos"}
        onClick={() => void save(edit(library, doc.id, { star: !star }), true)}
      >
        <Star size={15} fill={star ? "currentColor" : "none"} />
      </button>
      <button className="icon-action" aria-label={"Organizar " + doc.name} disabled={disabled} title="Organizar" onClick={open}>
        <Ellipsis size={15} />
      </button>
    </>
  );
}
