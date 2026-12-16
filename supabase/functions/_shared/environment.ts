import { sharing } from "./share.ts";
export function serve(route: Parameters<typeof sharing>[0]) {
  const get = (name: string) => Deno.env.get(name) ?? "";
  Deno.serve(
    sharing(route, {
      url: get("SUPABASE_URL"),
      anonKey: get("SUPABASE_ANON_KEY"),
      serviceKey: get("SUPABASE_SERVICE_ROLE_KEY"),
      allowedOrigins: get("VAULT_ALLOWED_ORIGINS")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
      pepper: get("SHARE_PEPPER"),
      cleanupKey: get("SHARE_CLEANUP_KEY"),
    }),
  );
}
