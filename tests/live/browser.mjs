import { getService } from "./connection.mjs";
import { testFiles } from "./browserFiles.mjs";
import { accountChecks } from "./account.mjs";
// Explicit live-browser test: confirmed temporary fixture, no emails; requires a running local frontend.
import { localGateway } from "./localGateway.mjs";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { deriveAuthPassword } from "../../src/core/crypto/vaultCrypto.ts";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { chromium, expect } = require("@playwright/test");
const { createClient } = require("@supabase/supabase-js");
const url = process.env.VITE_SUPABASE_URL;
const service = await getService(url);
const admin = createClient(url, service, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let id;
let temporaryFolder;
let browser;
let page;
const email = `browser-check-${randomUUID()}@example.invalid`;
const master = "Browser master " + randomUUID();
try {
  const created = await admin.auth.admin.createUser({
    email,
    password: await deriveAuthPassword(email, master),
    email_confirm: true,
  });
  if (created.error) throw created.error;
  id = created.data.user.id;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? "/usr/bin/chromium",
    ...(process.env.HTTPS_PROXY
      ? {
          proxy: {
            server: process.env.HTTPS_PROXY,
            bypass: "127.0.0.1,localhost",
          },
        }
      : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext();
  page = await context.newPage();
  const localHandler = await localGateway({
    url,
    anon: process.env.VITE_SUPABASE_ANON_KEY,
    service,
  });
  if (localHandler)
    await page.route(url + "/functions/v1/vault-access", async (route) => {
      const request = route.request();
      const response = await localHandler(
        new Request(request.url(), {
          method: request.method(),
          headers: await request.allHeaders(),
          ...(request.method() === "POST" ? { body: request.postData() } : {}),
        }),
      );
      await route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: Buffer.from(await response.arrayBuffer()),
      });
    });
  page.on("requestfailed", (r) => console.log("NETWORK_FAILURE:", new URL(r.url()).pathname, r.failure()?.errorText));
  page.on("response", (r) => {
    if (r.status() >= 400) console.log("HTTP_FAILURE:", new URL(r.url()).pathname, r.status());
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(new URL("/acceso", process.env.INFINYX_TEST_APP_URL ?? "http://127.0.0.1:5182/").href);
  if (process.env.INFINYX_LOCAL_TEST === "1") {
    await page.getByRole("tab", { name: "Crear cuenta" }).click();
    await page.getByLabel("Email corporativo").fill(email);
    await page.getByLabel("Contraseña maestra", { exact: true }).fill(randomUUID());
    await page.getByRole("button", { name: "Crear mi bóveda" }).click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("Si el correo es elegible");
    await expect(page.getByLabel("Código de confirmación")).toBeVisible();
    await page.getByRole("button", { name: "Ya tengo cuenta. Iniciar sesión" }).click();
    console.log("PASS: Una cuenta confirmada recibe respuesta neutra anti-enumeración");
  }
  await page.getByLabel("Email corporativo").fill(email);
  await page.getByLabel("Contraseña maestra", { exact: true }).fill(master);
  await page.getByRole("button", { name: "Desbloquear bóveda" }).click();
  await expect(page.getByRole("heading", { name: "Documentos protegidos" })).toBeVisible({ timeout: 20000 });
  console.log("PASS: Login real desde Chromium");
  temporaryFolder = await mkdtemp(join(tmpdir(), "infinyx-batch-"));
  await testFiles({ page, id, admin, temporaryFolder });
  if (process.env.INFINYX_LOCAL_TEST === "1") await accountChecks(page, admin, email, master);
  console.log("PASS: Vaciado real con confirmación y autorización de pestaña");
  await page.getByRole("button", { name: "Cerrar Sesión" }).click();
  await expect(page.getByRole("heading", { name: "Acceso a la bóveda" })).toBeVisible();
  assert.deepEqual(errors, []);
  console.log("PASS: Logout real sin errores de JavaScript");
} catch (error) {
  console.error("BROWSER_LIVE_FAILED:", error.message);
  if (page) console.error("UI_ALERTS:", await page.getByRole("alert").allTextContents());
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (temporaryFolder) await rm(temporaryFolder, { recursive: true, force: true });
  if (id) {
    const { data } = await admin.storage.from("vault_files").list(id, { limit: 100 });
    for (const folder of data ?? []) {
      if (!folder.id) {
        const { data: files } = await admin.storage.from("vault_files").list(id + "/" + folder.name, { limit: 100 });
        if (files?.length) await admin.storage.from("vault_files").remove(files.map((f) => id + "/" + folder.name + "/" + f.name));
      }
    }
    const result = await admin.auth.admin.deleteUser(id);
    if (result.error) {
      console.error("BROWSER_CLEANUP_FAILED");
      process.exitCode = 1;
    }
  }
}
