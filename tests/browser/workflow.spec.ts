import { test, expect } from "./test";
import { login, vaultFixture, email, master } from "./vault-fixture";
import { readFile } from "node:fs/promises";
import { unzipSync, strFromU8 } from "fflate";
test("registration, email confirmation and manual lock", async ({ page }) => {
  await vaultFixture(page);
  await page.route("**/auth/v1/signup*", (route) => route.fulfill({ json: { id: "test", email } }));
  await page.route("**/auth/v1/verify", (route) =>
    route.fulfill({ json: { access_token: "test", refresh_token: "test", expires_in: 3600, user: { id: "test", email } } }),
  );
  await page.goto("/acceso?registro");
  await page.getByLabel("Email corporativo").fill(email);
  await page.getByLabel("Contraseña maestra", { exact: true }).fill(master);
  await page.getByRole("button", { name: "Crear mi bóveda" }).click();
  await page.getByLabel("Código de confirmación").fill("123456");
  await page.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Cuenta confirmada");
  await page.getByLabel("Email corporativo").fill(email);
  await page.getByLabel("Contraseña maestra", { exact: true }).fill(master);
  await page.getByRole("button", { name: "Desbloquear bóveda" }).click();
  await page.getByRole("button", { name: "Bloquear", exact: true }).click();
  await expect(page.getByText(/Bóveda bloqueada/)).toBeVisible();
});
test("two versions, history, encrypted export and offline ZIP recovery", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  for (const body of ["first version", "second version"]) {
    await page.getByText("Proteger Nuevo Documento").click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({ name: "hello.txt", mimeType: "text/plain", buffer: Buffer.from(body) });
    if (state.versions.length) page.once("dialog", (d) => d.accept());
    await page.getByText("Cifrar y subir").click();
    await page.getByText("Cerrar y ver en catálogo").click();
  }
  await page.getByLabel("Visualizar hello.txt").click();
  await page.getByRole("button", { name: "Descargar v1" }).click();
  await page.getByLabel("Contraseña de descarga y eliminación", { exact: true }).fill(state.password);
  const first = page.waitForEvent("download");
  await page.getByText("Autorizar pestaña", { exact: true }).click();
  expect((await readFile(await (await first).path())).toString()).toBe("first version");
  await page.getByLabel("Cerrar modal").click();
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByText("Exportar copia cifrada").click();
  const pass = "independent backup passphrase";
  await page.getByLabel("Contraseña de la copia").fill(pass);
  const exporting = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar", exact: true }).click();
  const file = await (await exporting).path();
  expect((await readFile(file)).includes("second version")).toBe(false);
  await page.getByRole("button", { name: "Cerrar Sesión" }).click();
  await page.getByText("Abrir copia local").click();
  await page.getByLabel("Archivo cifrado").setInputFiles(file);
  await page.getByLabel("Contraseña de la copia").fill(pass);
  const zip = page.waitForEvent("download");
  await page.getByText("Descifrar ZIP").click();
  const entries = unzipSync(await readFile(await (await zip).path()));
  expect(strFromU8(entries[state.rows[0]!.id + "/hello.txt"]!)).toBe("second version");
});
test("folders, favorites, navigation, keyboard and filters", async ({ page }) => {
  await page.goto("/demo");
  await page.getByText(/Nueva carpeta/).click();
  await page.getByLabel("Nombre de la carpeta").fill("Archivo");
  await page.getByRole("button", { name: "Crear carpeta" }).click();
  await page.getByLabel("Organizar Atlas del océano.jpg").click();
  await page.getByRole("combobox", { name: "Carpeta", exact: true }).selectOption("Archivo");
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.getByRole("button", { name: "Archivo", exact: true }).click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(1);
  await page.getByLabel("Favorito Atlas del océano.jpg").click();
  await page.getByRole("button", { name: "Favoritos", exact: true }).click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(2);
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.getByRole("searchbox").fill("atlas");
  await page.getByText("Filtros", { exact: true }).click();
  await page.getByLabel("Tipo", { exact: true }).selectOption("pdf");
  await expect(page.getByText("Sin resultados")).toBeVisible();
  await page.getByRole("button", { name: "Limpiar" }).click();
  await page.getByRole("button", { name: "Archivo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Borrar todo" })).toHaveCount(0);
  await page.getByRole("group", { name: "Carpetas" }).getByRole("button", { name: "Borrar carpeta", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eliminar carpeta", exact: true }).click();
  await expect(page.getByRole("button", { name: "Archivo", exact: true })).toHaveCount(0);
  await expect(page.getByText("Atlas del océano.jpg")).toBeVisible();
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Resumen", exact: true }).click();
  await expect(page.getByText("Últimas versiones")).toBeVisible();
});
