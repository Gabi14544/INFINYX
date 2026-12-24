import { createCleanupHandler } from "./handler.ts";

const url = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const cleanupSecret = Deno.env.get("VAULT_CLEANUP_SECRET");
if (!url || !serviceKey || !cleanupSecret || cleanupSecret.length < 32) {
  throw new Error("Vault cleanup configuration is missing.");
}
Deno.serve(createCleanupHandler({ url, serviceKey, cleanupSecret }));
