import { expect, test } from "./test";
import { login, vaultFixture } from "./vault-fixture";

test("a missing migration blocks edits and can be retried after synchronization", async ({ page }) => {
  await vaultFixture(page, true);
  let legacy = true;
  await page.route("**/rest/v1/profiles*", (route) =>
    legacy ? route.fulfill({ json: { vault_salt: "ab".repeat(32) } }) : route.fallback(),
  );
  await login(page);
  const create = page.getByText("＋ Nueva carpeta");
  await expect(create).toBeVisible();
  await expect(create).toBeDisabled({ timeout: 2000 });
  await expect(page.getByRole("alert")).toContainText("20261110100000_library");
  legacy = false;
  await page.getByText("Sincronizar biblioteca").click();
  await expect(create).toBeEnabled();
});

test("confirmed folder writes, favorite persistence, rollback and revision conflict", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await page.getByText("Proteger Nuevo Documento").click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "item.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("example"),
    });
  await page.getByText("Cifrar y subir").click();
  await page.getByText("Cerrar y ver en catálogo").click();
  const star = page.getByLabel("Favorito item.txt");
  let offline = true;
  await page.route("**/rpc/save_library", (route) => (offline ? route.abort() : route.fallback()));
  await star.click();
  await expect(page.getByRole("alert")).toContainText("guardar");
  await expect(star).toHaveAttribute("aria-pressed", "false");
  offline = false;
  await star.click();
  await expect.poll(() => state.library_revision).toBe(1);
  await page.getByText("＋ Nueva carpeta").click();
  await page.getByLabel("Nombre de la carpeta").fill("Fotos");
  await page.getByRole("button", { name: "Crear carpeta" }).click();
  await page.getByRole("button", { name: "Fotos", exact: true }).click();
  await page.getByText("Renombrar carpeta").click();
  await page.getByLabel("Nombre de la carpeta").fill("Archivo");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.getByRole("heading", { name: "Archivo" })).toBeVisible();
  expect(state.library).not.toContain("Archivo");
  await page.reload();
  await login(page, false);
  await expect(page.getByRole("button", { name: "Archivo", exact: true })).toBeVisible();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.route("**/rpc/save_library", (r) => r.fulfill({ status: 400, json: { message: "Revision conflict" } }), { times: 1 });
  await star.click();
  await expect(page.getByRole("alert")).toContainText("otra pestaña");
  await expect(star).toBeDisabled();
  await page.getByText("Sincronizar biblioteca").click();
  await star.click();
  await expect.poll(() => state.library_revision).toBe(4);
  await expect(star).toHaveAttribute("aria-pressed", "false");
});
