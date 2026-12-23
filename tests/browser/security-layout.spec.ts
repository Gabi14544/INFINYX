import { test, expect } from "./test";
import { login, vaultFixture } from "./vault-fixture";

test("one focus ring surrounds search, including the icon and shortcut", async ({ page }, info) => {
  await page.goto("/demo");
  const box = page.getByRole("searchbox");
  const field = page.locator(".search-field");
  await expect(box).toBeVisible();
  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const theme of ["light", "dark"]) {
      await page.keyboard.press("Control+k");
      await expect(box).toBeFocused();
      await expect(box).toHaveCSS("outline-style", "none");
      await expect(box).toHaveCSS("border-radius", "0px");
      await expect(field).toHaveCSS("outline-style", "solid");
      await expect(field).toHaveCSS("border-radius", "10px");
      await info.attach(`search-${theme}-${width}`, {
        body: await page.locator(".filters").screenshot(),
        contentType: "image/png",
      });
      await page.keyboard.press("Tab");
      await expect(field).toHaveCSS("outline-style", "none");
      await expect(page.getByLabel("Orden", { exact: true })).toBeFocused();
      await field.locator("svg").click();
      await expect(box).toBeFocused();
      await page.getByLabel(/Cambiar a modo/).click();
    }
  }
});

test("a missing password can be set up directly from security", async ({ page }) => {
  await vaultFixture(page);
  await login(page);
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Seguridad", exact: true }).click();
  await expect(page.getByText("Configurada", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Cambiar contraseña de descarga")).toHaveCount(0);
  await page.getByRole("button", { name: /Crear contraseña de descarga/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
