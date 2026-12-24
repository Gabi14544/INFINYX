import { test, expect } from "./test";
import AxeBuilder from "@axe-core/playwright";
import { login, vaultFixture } from "./vault-fixture";
test("public pages and SEO", async ({ page }) => {
  for (const path of [
    "/",
    "/funciones",
    "/seguridad",
    "/como-funciona",
    "/ayuda",
    "/preguntas-frecuentes",
    "/terminos",
    "/privacidad",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", new RegExp(path + "$"));
    await expect(page.locator("meta[name=description]")).toHaveAttribute("content", /.+/);
  }
  await page.goto("/acceso");
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", "noindex");
});
for (const path of ["/", "/demo", "/acceso"])
  test("mobile layout and accessibility " + path, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  });
test("demo is isolated and resets changes", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("supabase.co")) calls.push(req.url());
  });
  await page.goto("/demo");
  await page.getByText("＋ Añadir ejemplo").click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(5);
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Actividad", exact: true }).click();
  await expect(page.getByText("5 eventos cargados")).toBeVisible();
  await page.getByText("Restablecer").click();
  await page.getByLabel("Organizar Atlas del océano.jpg").click();
  await page.getByText("Mover a papelera").click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(3);
  await page.getByRole("button", { name: "Papelera", exact: true }).click();
  await page.getByLabel("Organizar Atlas del océano.jpg").click();
  await page.getByText("Restaurar").click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(0);
  await page.getByText("Simular error").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-doc-item]")).toHaveCount(4);
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(4);
  expect(calls).toEqual([]);
});
test("encrypted organization and authorized preview", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await page.getByText("Proteger Nuevo Documento").click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "report.txt", mimeType: "text/plain", buffer: Buffer.from("sample private body") });
  await page.getByText("Cifrar y subir").click();
  await page.getByText("Cerrar y ver en catálogo").click();
  await page.getByLabel("Organizar report.txt").click();
  await page.getByLabel("Nombre visible").fill("Personal");
  await page.getByLabel("Etiquetas").fill("Sensitive");
  await page.getByText("Guardar", { exact: true }).click();
  await expect(page.getByText("Personal", { exact: true })).toBeVisible();
  expect(state.library).not.toContain("Sensitive");
  await page.reload();
  await login(page, false);
  await page.getByLabel("Visualizar Personal").click();
  await page.getByText("Ver contenido").click();
  expect(state.downloadCalls).toBe(0);
  await page.getByLabel("Contraseña de descarga y eliminación", { exact: true }).fill(state.password);
  await page.getByText("Autorizar pestaña", { exact: true }).click();
  await expect(page.getByText("sample private body")).toBeVisible();
  expect(state.downloadCalls).toBe(1);
});
