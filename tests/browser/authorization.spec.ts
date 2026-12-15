import { expect, test } from "./test";
import { vaultFixture, login } from "./vault-fixture";
test("a missing authorization password directs deletion to the explicit setup button", async ({ page }) => {
  const state = await vaultFixture(page);
  await login(page);
  await expect(
    page.getByRole("button", {
      name: "Crear contraseña de descarga y eliminación",
      exact: true,
    }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Proteger Nuevo Documento", exact: true }).first().click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "file.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello"),
    });
  await page.getByRole("button", { name: "Cifrar y subir", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar y ver en catálogo" }).click();
  await page.getByRole("button", { name: "Eliminar file.txt", exact: true }).click();
  await expect(page.getByText("Primero usa el botón “Crear contraseña de descarga y eliminación”.", { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.setupCalls).toBe(0);
  expect(state.rows).toHaveLength(1);
});

test("an existing password authorizes the first deletion and is reused for later downloads", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await expect(
    page.getByText("Contraseña de descarga y eliminación configurada.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Crear contraseña de descarga y eliminación",
      exact: true,
    }),
  ).toHaveCount(0);
  const upload = async (name: string) => {
    await page.getByRole("button", { name: "Proteger Nuevo Documento", exact: true }).first().click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name,
        mimeType: "text/plain",
        buffer: Buffer.from("hello"),
      });
    await page.getByRole("button", { name: "Cifrar y subir", exact: true }).click();
    await page.getByRole("button", { name: "Cerrar y ver en catálogo" }).click();
  };
  await upload("first.txt");
  await page.getByRole("button", { name: "Eliminar first.txt", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=password]").fill(state.password);
  await dialog.getByRole("button", { name: "Eliminar documento", exact: true }).click();
  await expect(page.getByText("Tu bóveda está vacía")).toBeVisible();
  expect(state.verifyCalls).toBe(1);
  await upload("second.txt");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar archivo second.txt", exact: true }).click();
  await download;
  expect(state.verifyCalls).toBe(1);
  expect(state.setupCalls).toBe(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a stalled password lookup never pretends to decrypt uploaded files and recovers on retry", async ({ page }) => {
  const state = await vaultFixture(page);
  let stalled = true;
  await page.route("https://test-project.supabase.co/functions/v1/vault-access", async (route) => {
    if (route.request().postDataJSON().action === "status" && stalled) return;
    await route.fallback();
  });
  await login(page);
  const create = page.getByRole("button", {
    name: "Crear contraseña de descarga y eliminación",
    exact: true,
  });
  await expect(create).toBeDisabled();
  await page.getByRole("button", { name: "Proteger Nuevo Documento", exact: true }).first().click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "during-check.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("test"),
    });
  await page.getByRole("button", { name: "Cifrar y subir", exact: true }).click();
  await page.getByRole("button", { name: "Cerrar y ver en catálogo" }).click();
  const download = page.getByRole("button", {
    name: "Descargar archivo during-check.txt",
    exact: true,
  });
  await expect(download).toHaveText("Descargar");
  await expect(download).toBeDisabled();
  await expect(page.getByText("Descifrando…", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("No se pudo consultar si existe", { timeout: 16000 });
  await expect(create).toBeVisible();
  await expect(download).toHaveText("Descargar");
  expect(state.downloadCalls).toBe(0);
  expect(state.setupCalls).toBe(0);
  stalled = false;
  await page.getByRole("button", { name: "Reintentar comprobación", exact: true }).click();
  await expect(create).toBeEnabled();
  await create.click();
  await expect(
    page.getByLabel("Nueva contraseña de descarga y eliminación", {
      exact: true,
    }),
  ).toBeVisible();
});

test("a blocked status request reports service availability without claiming a password exists", async ({ page }) => {
  await vaultFixture(page);
  await page.route("https://test-project.supabase.co/functions/v1/vault-access", async (route) => {
    if (route.request().postDataJSON().action === "status") return route.abort("failed");
    await route.fallback();
  });
  await login(page);
  await expect(page.getByRole("alert")).toContainText("No se pudo consultar si existe");
  await expect(
    page.getByRole("button", {
      name: "Crear contraseña de descarga y eliminación",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText("Descifrando…", { exact: true })).toHaveCount(0);
});
