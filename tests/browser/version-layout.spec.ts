import { test, expect } from "./test";
import { vaultFixture, login } from "./vault-fixture";
import AxeBuilder from "@axe-core/playwright";

test("preview fits the viewport and shows three accurate version sizes without downloading", async ({ page }, info) => {
  const state = await vaultFixture(page, true);
  await login(page);
  const name = "Contrato de servicios.txt";
  for (const size of [17, 250, 4096]) {
    await page.getByText("Proteger Nuevo Documento").click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.alloc(size, 65) });
    if (state.versions.length) page.once("dialog", (d) => d.accept());
    await page.getByText("Cifrar y subir").click();
    await page.getByText("Cerrar y ver en catálogo").click();
  }
  await page.getByLabel("Cambiar a modo claro").click();
  await page.getByLabel("Visualizar " + name).click();
  const dialog = page.locator("dialog.preview");
  const versions = dialog.locator("li");
  await expect(versions).toHaveCount(3);
  await expect(versions.first()).toContainText("v3");
  await expect(versions.first()).toContainText("4.0 KB");
  await expect(versions.nth(1)).toContainText("250 B");
  await expect(versions.last()).toContainText("17 B");
  await expect(dialog.locator("canvas")).toBeHidden();
  expect(state.downloadCalls).toBe(0);
  for (const [width, height] of [
    [1366, 768],
    [360, 800],
    [390, 844],
    [768, 1024],
    [1920, 1080],
  ] as const) {
    await page.setViewportSize({ width, height });
    const fit = await dialog.evaluate((el) => [el.scrollWidth <= el.clientWidth, el.scrollHeight <= el.clientHeight]);
    expect(fit[0]).toBeTruthy();
    if (width >= 1366) expect(fit[1]).toBeTruthy();
    await info.attach("preview-" + width, { body: await page.screenshot(), contentType: "image/png" });
  }
  const axe = await new AxeBuilder({ page }).include("dialog.preview").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await versions.nth(1).getByText("Ver contenido").click();
  await expect(page.getByLabel("Contraseña de descarga y eliminación", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("Visualizar " + name)).toBeFocused();
});
