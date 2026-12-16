import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";
import { localStack } from "./local-stack.mjs";
const { server, origin, url, anonKey, serviceKey } = await localStack();
try {
  for (const name of ["integration", "browser"]) {
    const child = spawn(process.execPath, ["tests/live/" + name + ".mjs"], {
      stdio: "inherit",
      env: {
        ...process.env,
        INFINYX_LOCAL_TEST: "1",
        LOCAL_TEST_SERVICE: serviceKey,
        VITE_SUPABASE_URL: url,
        VITE_SUPABASE_ANON_KEY: anonKey,
        INFINYX_TEST_LOCAL_GATEWAY: name === "integration" ? "1" : "0",
        INFINYX_TEST_APP_URL: origin,
        CHROMIUM_PATH: process.env.CHROMIUM_PATH ?? (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : chromium.executablePath()),
      },
    });
    const [code] = await once(child, "exit");
    if (code !== 0) process.exitCode = 1;
  }
} finally {
  await server.close();
}
