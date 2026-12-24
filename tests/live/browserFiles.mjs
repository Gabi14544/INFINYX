// Explicit live-browser test: confirmed temporary fixture, no emails; requires a running local frontend.
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { expect } = require("@playwright/test");
const { unzipSync, strFromU8 } = require("fflate");
export async function testFiles({ page, id, admin, temporaryFolder }) {
  await page.getByRole("button", { name: "Proteger Nuevo Documento", exact: true }).first().click();
  const payload = Buffer.from("Real browser encryption round trip " + randomUUID());
  await page.locator("input[type=file]").first().setInputFiles({
    name: "browser-check.txt",
    mimeType: "text/plain",
    buffer: payload,
  });
  await page.getByRole("button", { name: "Cifrar y subir", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cerrar y ver en catálogo" })).toBeVisible({ timeout: 20000 });
  await page.getByRole("button", { name: "Cerrar y ver en catálogo" }).click();
  await expect(
    page.getByRole("button", {
      name: "Descargar archivo browser-check.txt",
      exact: true,
    }),
  ).toBeVisible();
  console.log("PASS: Subida cifrada real desde Chromium");
  await page
    .getByRole("button", {
      name: "Crear contraseña de descarga y eliminación",
      exact: true,
    })
    .click();
  const dialog = page.getByRole("dialog");
  const second = "Browser separate " + randomUUID();
  await dialog.getByLabel("Nueva contraseña de descarga y eliminación", { exact: true }).fill(second);
  await dialog.getByLabel("Confirmar contraseña").fill(second);
  await dialog.getByRole("button", { name: "Crear contraseña", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Descargar archivo browser-check.txt",
      exact: true,
    })
    .click();
  await dialog.getByLabel("Contraseña de descarga y eliminación", { exact: true }).fill(second);
  const downloading = page.waitForEvent("download", { timeout: 20000 });
  await dialog.getByRole("button", { name: "Autorizar pestaña", exact: true }).click();
  const download = await downloading;
  assert((await readFile(await download.path())).equals(payload));
  console.log("PASS: Descarga y descifrado real idénticos al original en Chromium");
  if (process.env.INFINYX_LOCAL_TEST === "1") {
    const replacement = randomUUID();
    await page.getByRole("button", { name: "Administración", exact: true }).click();
    await page.getByRole("button", { name: "Seguridad", exact: true }).click();
    const panel = page.locator("details").filter({ hasText: "Cambiar contraseña de descarga" });
    await panel.locator("summary").click();
    await panel.locator("[name=current]").fill(second);
    await panel.locator("[name=next]").fill(replacement);
    await panel.locator("[name=confirm]").fill(replacement);
    await panel.getByRole("button", { name: "Confirmar cambio" }).click();
    await expect(panel.getByRole("status")).toContainText("actualizada", { timeout: 15000 });
    await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
    await page.getByRole("button", { name: "Descargar archivo browser-check.txt", exact: true }).click();
    const field = dialog.getByLabel("Contraseña de descarga y eliminación", { exact: true });
    const authorize = dialog.getByRole("button", { name: "Autorizar pestaña", exact: true });
    await field.fill(second);
    await authorize.click();
    await expect(dialog.getByRole("alert")).toContainText("incorrecta");
    console.log("PASS: Tras cambiar la contraseña, se invalida la autorización y se rechaza la clave anterior");
    await field.fill(replacement);
    const file = page.waitForEvent("download", { timeout: 20000 });
    await authorize.click();
    assert((await readFile(await (await file).path())).equals(payload));
    console.log("PASS: Descarga idéntica con la nueva contraseña");
  }
  await page.getByRole("button", { name: "Eliminar browser-check.txt", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eliminar documento", exact: true }).click();
  await expect(page.getByText("Tu bóveda está vacía")).toBeVisible({
    timeout: 20000,
  });
  console.log("PASS: Borrado real desde Chromium");

  const folder = join(temporaryFolder, "ClientFolder");
  await mkdir(join(folder, "Sub"), { recursive: true });
  await writeFile(join(folder, "a.txt"), "folder A");
  await writeFile(join(folder, "b.txt"), "folder B");
  await writeFile(join(folder, "Sub", "c.txt"), "folder C");
  await writeFile(join(folder, ".DS_Store"), "ignored system file");
  await page.getByRole("button", { name: "Proteger Nuevo Documento", exact: true }).first().click();
  await page.locator("input[webkitdirectory]").setInputFiles(folder);
  await page.getByRole("button", { name: "Cifrar y subir", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cerrar y ver en catálogo" })).toBeVisible({ timeout: 30000 });
  await page.getByRole("button", { name: "Cerrar y ver en catálogo" }).click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(1);
  await expect(page.getByText("Carpeta cifrada · 3 archivos · ZIP", { exact: true })).toBeVisible();
  console.log("PASS: Carpeta real con subcarpetas y descarte de archivos de sistema");
  const rows = await admin.from("documents").select("*").eq("user_id", id);
  const versions = await admin
    .from("document_versions")
    .select("*")
    .in(
      "document_id",
      rows.data.map((doc) => doc.id),
    );
  assert(!JSON.stringify(rows.data).includes("ClientFolder") && !JSON.stringify(versions.data).includes("ClientFolder"));
  assert(versions.data.every((v) => v.encrypted_metadata.startsWith("v2:")));
  console.log("PASS: Rutas de carpeta cifradas en el backend real");
  assert.equal(rows.data.length, 1);
  assert.equal(versions.data.length, 1);
  const star = page.getByLabel("Favorito ClientFolder");
  await star.click();
  await expect(star).toBeEnabled();
  await page.getByRole("button", { name: "Favoritos", exact: true }).click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  const profile = await admin.from("profiles").select("library,library_revision").eq("id", id).single();
  assert(profile.data.library_revision > 0 && !profile.data.library.includes("ClientFolder"));
  await star.click();
  await expect(page.locator("[data-doc-item]")).toHaveCount(0);
  await page.getByRole("button", { name: "Documentos", exact: true }).click();
  await expect(star).toBeEnabled();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  console.log("PASS: Favorito guardado y retirado en biblioteca cifrada");
  const folderDownload = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "Descargar archivo ClientFolder",
      exact: true,
    })
    .click();
  const folderZip = await folderDownload;
  assert.equal(folderZip.suggestedFilename(), "ClientFolder.zip");
  const entries = unzipSync(await readFile(await folderZip.path()));
  assert.deepEqual(Object.keys(entries).sort(), ["ClientFolder/Sub/c.txt", "ClientFolder/a.txt", "ClientFolder/b.txt"]);
  assert.equal(strFromU8(entries["ClientFolder/Sub/c.txt"]), "folder C");
  console.log("PASS: ZIP único conserva subcarpetas y reutiliza autorización de pestaña");
  await page.getByRole("button", { name: "Borrar todo", exact: true }).click();
  const all = page.getByRole("dialog");
  await expect(all.locator("input[type=password]")).toHaveCount(0);
  await all.getByRole("button", { name: "Vaciar bóveda", exact: true }).click();
  await expect(page.getByText("Tu bóveda está vacía")).toBeVisible({
    timeout: 30000,
  });
}
