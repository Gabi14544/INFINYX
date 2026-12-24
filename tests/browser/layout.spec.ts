import { test, expect } from "./test";
import AxeBuilder from "@axe-core/playwright";

const sizes = [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
] as const;
test("public CSS is ready before JS and the logo keeps the current document", async ({ page }) => {
  let requests = 0;
  page.on("request", (r) => {
    if (r.isNavigationRequest()) requests++;
  });
  await page.addInitScript(() => localStorage.setItem("infinyx-theme", "light"));
  await page.route("**/src/main.tsx*", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const brand = page.locator("header .brand");
  await expect(brand).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => !!document.querySelector<HTMLLinkElement>('head link[rel="stylesheet"]')?.sheet))
    .toBeTruthy();
  await expect(brand).toHaveCSS("display", "flex");
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await brand.click({ clickCount: 3 });
  await page.locator("footer .brand").click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  expect(requests).toBe(1);
  await page.goto("/demo");
  await page.locator(".bar .brand").click();
  await expect(page).toHaveURL(/\/$/);
  await page.waitForLoadState("load");
});
test("filters align in each library section at all five sizes", async ({ page }, info) => {
  await page.goto("/demo");
  await page.locator(".filters summary").click();
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const name of ["Documentos", "Favoritos", "Papelera", "Recientes", "Personal"]) {
      if (name === "Personal") await page.getByRole("button", { name: "Documentos", exact: true }).click();
      await page.getByRole("button", { name, exact: true }).click();
      const layout = () =>
        page.locator(".filter-fields").evaluate((el) => {
          const controls = Array.from(el.querySelectorAll("button,select,input"), (field) => field.getBoundingClientRect());
          return {
            aligned: controls.every((r) => r.height === 44 && r.left >= 0 && r.right <= innerWidth),
            rows: new Set(controls.map((r) => Math.round(r.bottom))).size,
            overflow: document.documentElement.scrollWidth > innerWidth,
          };
        });
      await expect.poll(layout, { message: `${name} a ${width}px` }).toMatchObject({
        aligned: true,
        overflow: false,
        ...(width >= 1366 ? { rows: 1 } : {}),
      });
    }
    await info.attach("filters-" + width, { body: await page.locator(".filters").screenshot(), contentType: "image/png" });
  }
  await page.getByRole("button", { name: "Documentos", exact: true }).click();
  await page.getByRole("searchbox").fill("Atlas");
  await page.getByLabel("Tipo", { exact: true }).selectOption("pdf");
  await expect(page.locator(".chips button")).toHaveCount(2);
  await page.getByLabel("Quitar filtro PDF").click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(1);
  await page.getByRole("button", { name: "Lista", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Tarjetas", exact: true }).click();
  await expect(page.locator(".cards-grid [data-doc-item]")).toHaveCount(1);
  await page.getByTitle("Cambiar a ascendente").click();
  await expect(page.getByTitle("Cambiar a descendente")).toBeVisible();
  const audit = await new AxeBuilder({ page })
    .include([".editorial-bar", ".filters"])
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
});
