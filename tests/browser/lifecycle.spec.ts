import { test, expect } from "./test";
import { login, vaultFixture } from "./vault-fixture";

test("a suspended tab locks on focus using the chosen deadline", async ({ page }) => {
  await vaultFixture(page, true);
  await page.addInitScript(() => localStorage.setItem("lockMinutes", "1"));
  await login(page);
  await expect(page.getByText("Tu bóveda está vacía")).toBeVisible();
  await page.evaluate(() => {
    const later = Date.now() + 61000;
    Date.now = () => later;
    window.dispatchEvent(new Event("focus"));
  });
  await expect(page.getByRole("status")).toContainText("inactividad");
  await expect(page.getByLabel("Email corporativo")).toBeVisible();
});

test("cancelled file reading discards pending work before any upload", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await page.getByText("Proteger Nuevo Documento").click();
  await page.locator("input[type=file]").first().setInputFiles({
    name: "sample.txt", mimeType: "text/plain", buffer: Buffer.from("hello"),
  });
  await page.evaluate(() => {
    const original = File.prototype.arrayBuffer;
    File.prototype.arrayBuffer = async function () {
      await new Promise<void>((resolve) => window.addEventListener("release-file", () => resolve(), { once: true }));
      return original.call(this);
    };
  });
  await page.getByText("Cifrar y subir").click();
  await page.getByText("Cancelar", { exact: true }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("release-file")));
  await expect(page.getByText("Cifrar y subir")).toBeEnabled();
  await page.getByText("Cancelar", { exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(state.uploads).toBe(0);
});

test("drop, dismiss protected actions and delete only the selected document", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await page.getByText("Proteger Nuevo Documento").click();
  await page.getByText(/Arrastra archivos/).evaluate((target) => {
    const dataTransfer = new DataTransfer();
    for (const name of ["a.txt", "b.txt"]) dataTransfer.items.add(new File([name], name, { type: "text/plain" }));
    target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer }));
  });
  await page.getByText("Cifrar 2 elementos").click();
  await page.getByText("Cerrar y ver en catálogo").click();
  const modal = page.getByRole("dialog");
  for (const action of ["Visualizar", "Eliminar"]) {
    await page.getByLabel(action + " a.txt", { exact: true }).click();
    await expect(modal).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
  }
  await page.getByLabel("Descargar archivo a.txt").click();
  await modal.getByText("Cancelar").click();
  expect(state.downloadCalls).toBe(0);
  await page.getByText("Seleccionar página").click();
  await page.getByLabel("Seleccionar documento b.txt").uncheck();
  const remove = page.getByRole("button", { name: "Eliminar seleccionados (1)" });
  await remove.click();
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  expect(state.rows).toHaveLength(2);
  await remove.click();
  await modal.locator("input[type=password]").fill(state.password);
  await modal.locator("button[type=submit]").click();
  await expect(page.getByLabel("Visualizar a.txt")).toHaveCount(0);
  await expect(page.getByLabel("Visualizar b.txt")).toBeVisible();
  expect(state.objects.size).toBe(1);
});
