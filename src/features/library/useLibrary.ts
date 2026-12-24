import { useState, useEffect, useRef, useCallback } from "react";
import { supabase } from "../../shared/lib/supabase";
import { activeVault } from "../vault/stores/vaultSession";
import { type Library, empty, sealLibrary, openLibrary } from "./model";

const schema = "Falta actualizar la biblioteca en Supabase. Revisa la migración 20261110100000_library y las posteriores.";
const conflict = "La biblioteca cambió en otra pestaña. Sincroniza antes de editar.";
const offline = "No se pudo guardar. Comprueba la conexión y vuelve a intentarlo.";

export function useLibrary() {
  const [library, setLibrary] = useState(empty);
  const [warning, warn] = useState("");
  const [phase, setPhase] = useState<"loading" | "ready" | "saving" | "blocked">("loading");
  const revision = useRef<number | null>(null);
  const [latest, setLatest] = useState<number | null>(null);
  const epoch = useRef(0);
  const pending = useRef(false);

  const load = useCallback(async () => {
    if (pending.current) return;
    const token = ++epoch.current;
    revision.current = null;
    let reason = "No se pudo leer la organización. Revisa la conexión y sincroniza la biblioteca.";
    try {
      const { user, vaultKey, check } = activeVault();
      const { data, error } = await supabase.from("profiles").select("library,library_revision").eq("id", user.id).single();
      const missing = data && (!Number.isInteger(data.library_revision) || !("library" in data));
      if (missing || error?.code === "42703" || error?.code === "PGRST204") reason = schema;
      if (error || !data || missing) throw Error();
      const rev = data.library_revision;
      reason = "No se pudo verificar la biblioteca cifrada. Se han bloqueado los cambios para proteger tus datos.";
      if (!data.library && rev !== 0) throw Error();
      const lib = data.library ? await openLibrary(data.library, vaultKey, user.id, rev) : empty;
      check();
      if (token !== epoch.current) return;
      revision.current = rev;
      setLatest(rev);
      setLibrary(lib);
      setPhase("ready");
    } catch {
      if (token !== epoch.current) return;
      warn(reason);
      setPhase("blocked");
    }
  }, []);
  useEffect(() => {
    const generation = epoch;
    const token = generation.current;
    queueMicrotask(() => {
      if (generation.current === token) void load();
    });
    return () => {
      generation.current++;
    };
  }, [load]);
  function reload() {
    if (pending.current) return;
    setPhase("loading");
    warn("");
    void load();
  }

  async function save(next: Library, optimistic = false) {
    const rev = revision.current;
    if (rev === null || pending.current) return "Espera a que se sincronice la biblioteca.";
    const token = epoch.current;
    pending.current = true;
    setPhase("saving");
    warn("");
    if (optimistic) setLibrary(next);
    let reason = offline;
    try {
      const { user, vaultKey, check } = activeVault();
      const value = await sealLibrary(next, vaultKey, user.id, rev + 1);
      check();
      const removed = Object.keys(next.items).filter((id) => next.items[id]?.trashed && !library.items[id]?.trashed);
      const args = { expected: rev, payload: value };
      const { data, error, status } =
        removed.length && import.meta.env.VITE_ENABLE_SHARING === "1"
          ? await supabase.rpc("save_library_with_trash", { ...args, removed })
          : await supabase.rpc("save_library", args);
      check();
      if (token !== epoch.current) return offline;
      if (error?.code === "PGRST202" || error?.code === "42883") reason = schema;
      else if (status === 409 || error?.message.includes("Revision conflict") || (!error && data !== rev + 1))
        reason = conflict;
      if (error || data !== rev + 1) throw Error();
      revision.current = data;
      setLatest(data);
      setLibrary(next);
      return "";
    } catch {
      if (token !== epoch.current) return offline;
      if (reason !== offline) revision.current = null;
      if (optimistic) setLibrary(library);
      warn(reason);
      return reason;
    } finally {
      pending.current = false;
      if (token === epoch.current) setPhase(revision.current === null ? "blocked" : "ready");
    }
  }
  return { revision: phase === "ready" ? latest : null, library, save, warning, reload, saving: phase === "saving", phase };
}
