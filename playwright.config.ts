import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
const binary = process.env.CHROMIUM_PATH ?? (!process.env.CI && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined);
const engine = process.env.PW_ENGINE ?? "chromium";
if (engine !== "chromium" && engine !== "firefox" && engine !== "webkit") throw Error("Motor inválido");
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 45000,
  expect: { timeout: 10000 },
  workers: 1,
  reporter: [[process.env.GITHUB_ACTIONS ? "github" : "list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://127.0.0.1:5180",
    browserName: engine,
    headless: process.env.PW_HEADED !== "1",
    locale: "es-ES",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: engine === "chromium" ? { executablePath: binary, args: ["--disable-dev-shm-usage"] } : {},
  },
  webServer: {
    command: "pnpm run dev --port 5180 --strictPort",
    url: "http://127.0.0.1:5180",
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: "https://test-project.supabase.co", VITE_SUPABASE_ANON_KEY: "browser-test-public-placeholder" },
  },
});
