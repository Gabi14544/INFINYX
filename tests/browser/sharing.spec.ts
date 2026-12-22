import { test, expect } from "./test";
test("comparación de versiones, intercambio y reinicio en pantalla angosta", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Comparar documentos" }).click();
  const compare = page.getByRole("main").getByRole("button", { name: "Comparar documentos" });
  await expect(compare).toBeDisabled();
  for (const side of ["A", "B"])
    await page.getByRole("combobox", { name: "Archivo " + side }).selectOption({ label: "Notas de la reunión.txt" });
  await compare.click();
  await expect(page.getByText(/dos veces la misma/)).toBeVisible();
  await page.getByRole("combobox", { name: "Versión B" }).selectOption({ label: "Versión 1" });
  await compare.click();
  await expect(page.getByText("Contenido idéntico")).toBeVisible();
  await expect(page.locator(".verdict code")).toHaveCount(2);
  await page.getByRole("button", { name: "Intercambiar" }).click();
  await expect(page.locator(".verdict")).toHaveCount(0);
  await page.getByRole("combobox", { name: "Archivo B" }).selectOption({ label: "Atlas del océano.jpg" });
  await compare.click();
  await expect(page.getByText("Contenido diferente")).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Limpiar", exact: true }).click();
  await expect(compare).toBeDisabled();
});
test("la demo permite simular ambos permisos sin contactar a Supabase", async ({ page }) => {
  let remote = 0;
  page.on("request", (r) => {
    if (r.url().includes("supabase.co") || r.url().includes("/functions/v1/")) remote++;
  });
  await page.goto("/demo");
  const click = async (name: string) => page.getByRole("button", { name, exact: true }).click();
  await click("Acceso temporal");
  await page.getByLabel("Nombre del acceso").fill("Ejemplo");
  await page.getByLabel("Subir archivos").check();
  await click("Continuar");
  await click("Toda la bóveda actual");
  await expect(page.getByText("7 versiones seleccionadas")).toBeVisible();
  await click("Continuar");
  await click("10 min");
  await click("Continuar");
  await expect(page.getByText(/Duración de 10 min/)).toBeVisible();
  await click("Simular acceso");
  await expect(page.getByText("Simulación terminada")).toBeVisible();
  await click("Finalizar");
  await page.getByLabel("Nombre del acceso").fill("Solo subida");
  await page.getByLabel("Descargar documentos").uncheck();
  await expect(page.getByRole("button", { name: "Continuar" })).toBeDisabled();
  await page.getByLabel("Subir archivos").check();
  await click("Continuar");
  await expect(page.getByText("Vigencia")).toBeVisible();
  expect(remote).toBe(0);
});
test("la ruta de invitados borra el fragmento cuando la función está deshabilitada", async ({ page }) => {
  await page.goto("/compartir/#secreto");
  await expect(page.getByText(/no admite accesos/)).toBeVisible();
  await page.goto("/c/#secreto");
  await expect(page.getByText(/no admite accesos/)).toBeVisible();
  expect(page.url()).not.toContain("secreto");
});
