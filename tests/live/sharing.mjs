import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { deriveAuthPassword } from "../../src/core/crypto/vaultCrypto.ts";
import { localStack } from "../../scripts/local-stack.mjs";
import { existsSync } from "node:fs";

const { server, origin, url, serviceKey, sweep } = await localStack();
assert.equal(url, "http://127.0.0.1:54321");
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const email = "sharing-" + randomUUID() + "@example.invalid";
const master = randomUUID(),
  password = randomUUID();
const text = "Private test " + randomUUID();
const payload = (name, content) => ({ name, mimeType: "text/plain", buffer: Buffer.from(content) });
const button = (page, name) => page.getByRole("button", { name, exact: true });
let id, browser, page, guest;
const check = expect.configure({ timeout: 12000 });
try {
  const user = await admin.auth.admin.createUser({
    email,
    password: await deriveAuthPassword(email, master),
    email_confirm: true,
  });
  assert.ifError(user.error);
  id = user.data.user.id;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  page = await browser.newPage({ viewport: { width: 1366, height: 800 } });
  guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  for (const p of [page, guest]) {
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => console.log("UI_ERROR", e.name, e.message.slice(0, 130)));
    p.on("response", (r) => {
      if (r.status() >= 400) console.log("HTTP", new URL(r.url()).pathname, r.status());
    });
  }
  await page.goto(origin + "/acceso");
  await page.getByLabel("Email corporativo").fill(email);
  await page.getByLabel("Contraseña maestra", { exact: true }).fill(master);
  await button(page, "Desbloquear bóveda").click();
  await button(page, "Crear contraseña de descarga y eliminación").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nueva contraseña de descarga y eliminación", { exact: true }).fill(password);
  await dialog.getByLabel("Confirmar contraseña").fill(password);
  await button(dialog, "Crear contraseña").click();
  await check(dialog).toHaveCount(0);
  for (const body of [text, text + "2", text]) {
    await button(page, "Proteger Nuevo Documento").first().click();
    await page.locator("input[type=file]").first().setInputFiles(payload("contrato.txt", body));
    if (body !== text || (await page.locator("[data-doc-item]").count())) page.once("dialog", (d) => d.accept());
    await button(page, "Cifrar y subir").click();
    await button(page, "Cerrar y ver en catálogo").click();
  }
  await button(page, "Herramientas").click();
  await page.getByRole("navigation", { name: "Secciones de Herramientas" }).getByRole("button", { name: "Comparar documentos", exact: true }).click();
  for (const part of ["A", "B"])
    await page.getByRole("combobox", { name: "Archivo " + part }).selectOption({ label: "contrato.txt" });
  await page.getByRole("combobox", { name: "Versión B" }).selectOption({ label: "Versión 1" });
  await button(page.getByRole("main"), "Comparar documentos").last().click();
  await check(page.getByText("Contenido idéntico")).toBeVisible();
  await page.getByRole("combobox", { name: "Versión B" }).selectOption({ label: "Versión 2" });
  await button(page.getByRole("main"), "Comparar documentos").last().click();
  await check(page.getByText("Contenido diferente")).toBeVisible();
  console.log("PASS: SHA-256 real v1 = v3 y v2 diferente");
  await button(page, "Acceso temporal").click();
  await button(page, "Crear enlace").click();
  await page.getByLabel("Nombre del acceso").fill("Contador");
  await page.getByLabel("Subir archivos").check();
  await button(page, "Continuar").click();
  await page.getByLabel(/^v1 ·/).check();
  await button(page, "Continuar").click();
  await button(page, "5 min").click();
  await button(page, "Continuar").click();
  await page.getByLabel("Contraseña de descarga", { exact: true }).fill(password);
  await button(page, "Crear enlace").click();
  await check(page.getByText("Acceso temporal creado")).toBeVisible({ timeout: 25000 });
  const [href, pin] = await page.locator(".receipt code").allTextContents();
  assert(href.startsWith(origin + "/c/#") && pin.length === 8);
  const rawFragment = Buffer.from(href.split("#")[1], "base64url");
  assert.equal(rawFragment.length, 48);
  const hex = rawFragment.subarray(0, 16).toString("hex");
  const link = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  const snapshot = await admin.storage.from("vault_shares").list(link);
  assert.equal(snapshot.data?.length, 1);
  const object = await admin.storage.from("vault_shares").download(link + "/" + snapshot.data[0].name);
  assert.ifError(object.error);
  assert(!Buffer.from(await object.data.arrayBuffer()).includes(text));
  console.log("PASS: copia temporal cifrada y selección exacta");
  await button(page, "Finalizar").click();
  await guest.goto(href);
  const field = guest.getByLabel("Código de seguridad");
  await field.fill(pin === "00000000" ? "11111111" : "00000000");
  await button(guest, "Verificar acceso").click();
  await check(guest.getByRole("alert")).toBeVisible();
  await field.fill(pin);
  await button(guest, "Verificar acceso").click();
  await check(guest.locator(".guest-file")).toHaveCount(1);
  assert(!guest.url().includes("#"));
  const downloading = guest.waitForEvent("download");
  await button(guest, "Descargar").click();
  assert.equal(await readFile(await (await downloading).path(), "utf8"), text);
  console.log("PASS: código inválido rechazado y descarga íntegra sin cuenta");
  await check(guest.locator("input[type=file]")).toBeEnabled();
  await guest
    .locator("input[type=file]")
    .setInputFiles([payload("entrante.txt", text), payload("rechazar.txt", "reject"), payload("otro.txt", text + "dos")]);
  await check(guest.getByRole("status")).toContainText("3 de 3");
  page.once("dialog", (d) => d.accept());
  await button(page, "Revocar acceso").click();
  await check(page.locator(".pill")).toHaveText("Revocado");
  await button(guest, "Descargar").click();
  await check(guest.getByText("Acceso cerrado")).toBeVisible();
  console.log("PASS: revocación de sesión de invitado abierta");
  await button(page, "Bandeja de entrada").click();
  const entry = (name) => page.locator("article").filter({ hasText: name });
  page.once("dialog", (d) => d.accept());
  await button(entry("rechazar.txt"), "Rechazar").click();
  await check(entry("rechazar.txt")).toHaveCount(0);
  await button(entry("entrante.txt"), "Aceptar en la bóveda").click();
  await check(entry("entrante.txt")).toHaveCount(0);
  const other = entry("otro.txt");
  await other.getByLabel("Nombre de destino").fill("entrante.txt");
  const accept = button(other, "Aceptar en la bóveda");
  for (const cancel of [true, false]) {
    const prompt = page.waitForEvent("dialog");
    const clicked = accept.click();
    const dialog = await prompt;
    assert.match(dialog.message(), /Crear la versión 2/);
    await (cancel ? dialog.dismiss() : dialog.accept());
    await clicked;
    if (cancel) await check(accept).toBeEnabled();
  }
  console.log("PASS: cancelar o confirmar un nombre repetido para crear v2");
  await check(page.getByText("Sin entregas pendientes")).toBeVisible();
  await button(page, "Biblioteca").click();
  const pending = page.waitForEvent("download");
  await button(page, "Descargar archivo entrante.txt").click();
  await dialog.getByLabel("Contraseña de descarga y eliminación", { exact: true }).fill(password);
  await button(dialog, "Autorizar pestaña").click();
  assert.equal(await readFile(await (await pending).path(), "utf8"), text + "dos");
  console.log("PASS: bandeja cifrada, rechazo e importación íntegra");
  await button(page, "Herramientas").click();
  await button(page, "Acceso temporal").click();
  await button(page, "Crear enlace").click();
  await page.getByLabel("Nombre del acceso").fill("Solo entregas");
  await page.getByLabel("Subir archivos").check();
  await page.getByLabel("Descargar documentos").uncheck();
  await button(page, "Continuar").click();
  await page.getByLabel("Cantidad de archivos").fill("1");
  await button(page, "Continuar").click();
  await page.getByLabel("Contraseña de descarga", { exact: true }).fill(password);
  await button(page, "Crear enlace").click();
  await check(page.getByText("Acceso temporal creado")).toBeVisible({ timeout: 25000 });
  const [second, code] = await page.locator(".receipt code").allTextContents();
  await guest.goto(second);
  await field.fill(code);
  await button(guest, "Verificar acceso").click();
  await check(guest.locator("input[type=file]")).toBeEnabled();
  await check(button(guest, "Descargar")).toHaveCount(0);
  await guest.locator("input[type=file]").setInputFiles([payload("x", text), payload("y", text)]);
  await check(guest.getByRole("alert")).toContainText("límite");
  await button(guest, "Cerrar acceso").click();
  await check(guest.getByText("Acceso cerrado")).toBeVisible();
  console.log("PASS: solo entregas sin catálogo, tope de archivos y salida");
  assert.equal((await sweep()).status, 200);
  for (const b of ["vault_inbox", "vault_shares"]) assert.equal((await admin.storage.from(b).list(link)).data?.length, 0);
  console.log("PASS: limpieza física de copias sin tocar originales");
} catch (e) {
  for (const p of [page, guest]) if (p) console.log("Avisos", await p.getByRole("alert").allTextContents());
  console.error(e.message.slice(0, 450));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (id) {
    for (const folder of (await admin.storage.from("vault_files").list(id)).data ?? []) {
      const dir = id + "/" + folder.name;
      const files = (await admin.storage.from("vault_files").list(dir)).data ?? [];
      if (files.length) await admin.storage.from("vault_files").remove(files.map((f) => dir + "/" + f.name));
    }
    assert.ifError((await admin.auth.admin.deleteUser(id)).error);
    await sweep();
  }
  await server.close();
}
