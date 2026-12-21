import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";
import { readPublicConfig } from "./config";
const config = readPublicConfig(import.meta.env);
// Keep session tokens strictly in memory (never written to localStorage).
export const supabase = createClient<Database>(config.url, config.key, {
  auth: {
    persistSession: false,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
