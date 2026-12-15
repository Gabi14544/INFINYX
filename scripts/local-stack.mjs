import { execFileSync } from "node:child_process";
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
  const gateway = {
    name: "local-vault-access",
    configureServer(server) {
      server.middlewares.use("/functions/v1/vault-access", async (req, res) => {
        try {
          const input = new Request(origin + "/functions/v1/vault-access", {
            method: req.method,
            headers: req.headers,
            duplex: "half",
            body: req.method === "POST" ? Readable.toWeb(req) : undefined,
          });
          const out = await handle(input);
          res.writeHead(out.status, Object.fromEntries(out.headers));
          res.end(Buffer.from(await out.arrayBuffer()));
        } catch {
          res.writeHead(500);
          res.end();
        }
      });
    },
  };
  Object.assign(process.env, { VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: anonKey, VITE_ENABLE_KEY_ROTATION: "1" });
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
  return { server, origin, url, anonKey, serviceKey };
}
