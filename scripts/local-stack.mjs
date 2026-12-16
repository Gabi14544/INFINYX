import { mac } from "../supabase/functions/_shared/request.ts";
import { execFileSync } from "node:child_process";
import { sharing } from "../supabase/functions/_shared/share.ts";
import { Readable } from "node:stream";
import { createServer } from "vite";
import { createHandler } from "../supabase/functions/vault-access/handler.ts";
export async function localStack() {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }),
  );
  const { API_URL: url, ANON_KEY: anonKey, SERVICE_ROLE_KEY: serviceKey } = config;
  if (url !== "http://127.0.0.1:54321" || !anonKey || !serviceKey) throw Error("Start the isolated Supabase stack first.");
  const origin = "http://127.0.0.1:5182";
  const handle = createHandler({ url, anonKey, serviceKey, allowedOrigins: [origin] });
  const shareConfig = {
    url,
    anonKey,
    serviceKey,
    allowedOrigins: [origin],
    pepper: await mac(serviceKey, "local-only-sharing"),
    cleanupKey: crypto.randomUUID(),
  };
  const handlers = {
    "vault-access": handle,
    "share-management": sharing("management", shareConfig),
    "share-access": sharing("access", shareConfig),
    "share-cleanup": sharing("cleanup", shareConfig),
  };
  const gateway = {
    name: "local-vault-access",
    configureServer(server) {
      for (const [name, handler] of Object.entries(handlers))
        server.middlewares.use("/functions/v1/" + name, async (req, res) => {
          try {
            const input = new Request(origin + "/functions/v1/" + name + req.url, {
              method: req.method,
              headers: req.headers,
              duplex: "half",
              body: req.method === "POST" ? Readable.toWeb(req) : undefined,
            });
            const out = await handler(input);
            res.writeHead(out.status, Object.fromEntries(out.headers));
            res.end(Buffer.from(await out.arrayBuffer()));
          } catch {
            res.writeHead(500);
            res.end();
          }
        });
    },
  };
  Object.assign(process.env, {
    VITE_ENABLE_SHARING: "1",
    VITE_SUPABASE_URL: origin,
    VITE_SUPABASE_ANON_KEY: anonKey,
    VITE_ENABLE_KEY_ROTATION: "1",
  });
  const server = await createServer({
    // Keep local Supabase and the instrumented browser suite from invalidating each other.
    cacheDir: "node_modules/.vite-supabase",
    plugins: [gateway],
    server: {
      host: "127.0.0.1",
      port: 5182,
      strictPort: true,
      proxy: { "^/(auth|rest|storage)/v1/": { target: url, changeOrigin: true } },
      watch: { ignored: ["**/coverage/**", "**/playwright-report/**", "**/test-results/**"] },
    },
  });
  await server.listen();
  const sweep = () =>
    handlers["share-cleanup"](
      new Request(origin, { method: "POST", headers: { authorization: "Bearer " + shareConfig.cleanupKey } }),
    );
  const timer = setInterval(() => void sweep().catch(() => {}), 900000);
  server.httpServer.on("close", () => clearInterval(timer));
  return { sweep, server, origin, url, anonKey, serviceKey };
}
