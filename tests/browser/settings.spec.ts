import { test, expect } from "./test";
import { login, vaultFixture } from "./vault-fixture";

test("visual round trip of color preferences and responsive menu", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/demo");
  const root = page.locator(".catalog");
  await expect(page.getByRole("heading", { name: "Documentos protegidos" })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const shot = async () => {
    await page.mouse.move(0, 0);
    return root.screenshot({ animations: "disabled" });
  };
  const light = await shot();
  await page.getByLabel("Cambiar a modo oscuro").click();
  const dark = await shot();
  expect(dark.equals(light)).toBe(false);
  await info.attach("light", { body: light, contentType: "image/png" });
  await info.attach("dark", { body: dark, contentType: "image/png" });
  await page.getByLabel("Cambiar a modo claro").click();
  await expect.poll(async () => (await shot()).equals(light)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Menú", exact: true }).click();
  await expect(page.locator("aside.editorial-drawer")).toBeVisible();
  await page.getByRole("button", { name: "Cerrar menú", exact: true }).click();
  await expect(page.locator("aside.editorial-drawer")).toHaveCount(0);
});

test("activity, sessions, second password rotation and settings", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Actividad", exact: true }).click();
  await expect(page.getByText("Documento protegido")).toBeVisible();
  await page.getByRole("button", { name: "Seguridad", exact: true }).click();
  await expect(page.getByText(/1.0 KB ocupados/)).toBeVisible();
  await page.getByText("Sesiones registradas (1)").click();
  await expect(page.getByText(/Inicio ·/)).toBeVisible();
  await page.getByText("Cambiar contraseña de descarga").click();
  const next = "new independent password";
  await page.locator("[name=current]").fill(state.password);
  await page.locator("[name=next]").fill(next);
  await page.locator("[name=confirm]").fill(next);
  await page.getByText("Confirmar cambio").click();
  await expect(page.getByText("Contraseña adicional actualizada.")).toBeVisible();
  expect(state.password).toBe(next);
  await page.getByText("Cerrar otras sesiones").click();
  await expect(page.getByText(/Se revocaron/)).toBeVisible();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByText("Olvidar autorización de descarga").click();
  await expect(page.getByText("Autorización eliminada.")).toBeVisible();
  await page.getByRole("combobox", { name: "Tiempo máximo" }).selectOption("1");
  await expect(page.getByLabel("Email corporativo")).toBeVisible();
});
