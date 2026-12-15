import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./test";
import { login, vaultFixture } from "./vault-fixture";

test("one focus ring surrounds search, including the icon and shortcut", async ({ page }, info) => {
  await page.goto("/demo");
  const box = page.getByRole("searchbox");
  const field = page.locator(".search-field");
  await expect(box).toBeVisible();
  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const theme of ["dark", "light"]) {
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

test.describe("Security", () => {
  if (process.env.PW_ENGINE === "firefox") {
    test.use({
      launchOptions: { firefoxUserPrefs: { "javascript.options.ion": false, "javascript.options.baselinejit": false } },
    });
  }
  for (const theme of ["dark", "light"]) {
    test(`security controls fit desktop and mobile in ${theme} mode`, async ({ page }, info) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await vaultFixture(page, true);
      await login(page);
      await page.getByRole("button", { name: "Seguridad" }).click();
      await expect(page.getByText("Configurada", { exact: true })).toBeVisible();
      await expect(page.getByText("Sin activar")).toBeVisible();
      await expect(page.getByRole("button", { name: "Añadir autenticador" })).toHaveCSS("display", "flex");
      await expect(page.getByText(/ocupados/)).toBeVisible();
      await expect(page.getByText("Proteger Nuevo Documento")).toHaveCount(0);
      const cards = page.locator(".security-grid");
      if (theme === "light") await page.getByLabel("Cambiar a modo claro").click();
      await expect(page.getByLabel(theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro")).toBeVisible();
      for (const width of [1920, 1366, 1024, 768, 390, 360]) {
        await page.setViewportSize({ width, height: 850 });
        await page.mouse.move(0, 0);
        await page.evaluate(async () => {
          await document.fonts.ready;
        });
        expect(
          await cards.evaluate((el) => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth),
        ).toBeTruthy();
        const [password, factor] = await cards
          .locator(":scope > section")
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
        expect(password === factor).toBe(width >= 1366);
        if (width === 1366 || width === 390) {
          await info.attach(`security-${theme}-${width}`, {
            body: await page.screenshot({ fullPage: true }),
            contentType: "image/png",
          });
        }
      }
      await page.getByText("Cambiar contraseña de descarga").click();
      await expect(page.getByLabel("Contraseña actual")).toBeVisible();
      await page.getByText(/Sesiones registradas/).click();
      await expect(page.getByText(/Inicio ·/)).toBeVisible();
      expect(await cards.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
      for (const name of ["Contraseña de descarga", "Segundo factor TOTP", "Sesión actual"]) {
        await expect(cards.getByRole("region", { name, exact: true })).toBeVisible();
      }
      await expect(cards.getByLabel("Confirma la nueva contraseña")).toHaveAttribute("type", "password");
      await expect(cards.getByRole("button", { name: "Confirmar cambio" })).toBeEnabled();

      // Muestra los tres paneles completos durante la auditoría del formulario y el historial.
      await page.setViewportSize({ width: 1440, height: 1600 });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      const audit = await new AxeBuilder({ page })
        .include(".security-grid")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    });
  }
});

test("a missing password can be set up directly from security", async ({ page }) => {
  await vaultFixture(page);
  await login(page);
  await page.getByRole("button", { name: "Seguridad" }).click();
  await expect(page.getByText("Configurada", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Cambiar contraseña de descarga")).toHaveCount(0);
  await page.getByRole("button", { name: /Crear contraseña de descarga/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
