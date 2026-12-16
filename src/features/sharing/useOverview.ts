import { useState, useEffect, useCallback } from "react";
import { enabled, reason } from "./api";
import { overview, type Overview } from "./owner";

export function useOverview() {
  const [data, set] = useState<Overview>();
  const [error, warn] = useState("");
  const [generation, bump] = useState(0);
  const refresh = useCallback(() => bump((n) => n + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const load = async () => {
      try {
        const result = await overview();
        if (current) {
          set(result);
          warn("");
        }
      } catch (e) {
        if (current) warn(reason(e));
      }
    };
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [generation]);
  return { data, refresh, error };
}
