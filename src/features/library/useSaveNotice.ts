import { useState, useEffect } from "react";
import type { Save } from "./model";

export function useSaveNotice(persist: Save) {
  const [toast, notify] = useState("");
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => notify(""), 2000);
    return () => clearTimeout(timer);
  }, [toast]);
  const save: Save = async (next, optimistic) => {
    notify("");
    const message = await persist(next, optimistic);
    if (!message) notify("Cambios guardados");
    return message;
  };
  return { save, toast };
}
