import { createHandler } from "../../supabase/functions/vault-access/handler.ts";
export async function localGateway(config) {
  if (process.env.INFINYX_TEST_LOCAL_GATEWAY !== "1") return null;
  console.log("TEST_TRANSPORT=LOCAL_HANDLER_REAL_SUPABASE (no Edge deployment)");
  return createHandler({
    url: config.url,
    anonKey: config.anon,
    serviceKey: config.service,
    allowedOrigins: ["http://127.0.0.1:5173", new URL(process.env.INFINYX_TEST_APP_URL ?? "http://127.0.0.1:5182").origin],
  });
}
