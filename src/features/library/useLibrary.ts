import { useState, useEffect, useRef } from "react";
import { supabase } from "../../shared/lib/supabase";
import { activeVault } from "../vault/stores/vaultSession";
import { type Library, empty, sealLibrary, openLibrary } from "./model";
export function useLibrary() {
  const [library, setLibrary] = useState(empty);
  const [warning, warn] = useState("");
  const [saving, setSaving] = useState(false);
  const revision = useRef<number | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    let current = true;
    const { user, vaultKey, check } = activeVault();
    async function load() {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      if (error || !data) throw Error();
      const lib = data.library ? await openLibrary(data.library, vaultKey, user.id, data.library_revision) : empty;
      check();
      if (current) {
        revision.current = data.library_revision ?? null;
        setLibrary(lib);
      }
    }
    void load().catch(() => {
      if (current) warn("No se pudo leer la organización. Recarga antes de editar.");
    });
    return () => {
      current = false;
    };
  }, []);
  async function save(next: Library) {
    if (pending.current) {
      warn("Hay un cambio pendiente. Espera a que se guarde antes de editar.");
      return;
    }
    const rev = revision.current;
    if (rev === null) {
      warn("La organización requiere un perfil sincronizado con la migración v3.");
      return;
    }
    pending.current = true;
    setSaving(true);
    warn("");
    try {
      const { user, vaultKey, check } = activeVault();
      const value = await sealLibrary(next, vaultKey, user.id, rev + 1);
      check();
      const { data, error } = await supabase.rpc("save_library", { expected: rev, payload: value });
      check();
      if (error || data !== rev + 1) throw Error();
      revision.current = data;
      setLibrary(next);
    } catch {
      warn("No se guardaron los cambios. Vuelve a abrir la bóveda para sincronizar.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }
  return { library, save, warning, saving };
}
