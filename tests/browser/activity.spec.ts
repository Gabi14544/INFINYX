import { test, expect } from "./test";
import { login, vaultFixture } from "./vault-fixture";
import AxeBuilder from "@axe-core/playwright";
test("activity paginates, retries, filters and keeps private details out", async ({ page }, info) => {
  await vaultFixture(page, true);
  const events = Array.from({ length: 52 }, (_, i) => ({
    id: String(i),
    created_at: new Date(2026, 7, 10, 12, 0, 59 - i).toISOString(),
    action: i % 2 ? "UPLOAD" : "DELETE",
  }));
  let fail = true;
  await page.route("**/rest/v1/audit_logs*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("select")).toBe("id,action,created_at");
    if (fail) return route.fulfill({ status: 403, json: { message: "blocked" } });
    const offset = Number(params.get("offset"));
    const items = events.filter((e) => !params.has("action") || params.get("action") === "eq." + e.action);
    await route.fulfill({ json: params.has("created_at") ? [] : items.slice(offset, offset + Number(params.get("limit"))) });
  });
  await login(page);
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Actividad", exact: true }).click();
  await expect(page.getByText("Borrar todo")).toHaveCount(0);
  await expect(page.getByText("Proteger Nuevo Documento")).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText("No se pudo");
  fail = false;
  await page.getByText("Reintentar").click();
  await expect(page.locator(".ledger li")).toHaveCount(50);
  await page.getByText("Cargar más").click();
  await expect(page.locator(".ledger li")).toHaveCount(52);
  await page.getByLabel("Acción", { exact: true }).selectOption("DELETE");
  await expect(page.locator(".ledger li")).toHaveCount(26);
  await expect(page.getByText("Documento protegido")).toHaveCount(0);
  await page.getByLabel("Fecha de actividad").fill("2026-08-01");
  await expect(page.getByText("Sin eventos para mostrar")).toBeVisible();
  await page.getByText("Limpiar").click();
  await expect(page.locator(".ledger li")).toHaveCount(50);
  const audit = await new AxeBuilder({ page }).include(".activity").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
  for (const [width, height] of [
    [1366, 768],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.locator(".activity").scrollIntoViewIfNeeded();
    await info.attach("activity-" + width, { body: await page.screenshot(), contentType: "image/png" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  }
});
