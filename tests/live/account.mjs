import { expect } from "@playwright/test";
import { randomUUID, createHmac } from "node:crypto";
function totp(secret) {
  const bits = [...secret.toUpperCase().replace(/=+$/, "")]
    .map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((bytes) => Number.parseInt(bytes, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", key).update(step).digest();
  return String((digest.readUInt32BE(digest.at(-1) & 15) & 0x7fffffff) % 1000000).padStart(6, "0");
}
export async function accountChecks(page, admin, email, master) {
  const marker = "Carpeta privada";
  const open = async (pass) => {
    await page.getByLabel("Email corporativo").fill(email);
    await page.getByLabel("Contraseña maestra", { exact: true }).fill(pass);
    await page.getByRole("button", { name: "Desbloquear bóveda" }).click();
    await expect(page.getByRole("button", { name: marker })).toBeVisible({ timeout: 15000 });
  };
  async function change(container, old, pass) {
    await container.locator("[name=current]").fill(old);
    await container.locator("[name=next]").fill(pass);
    await container.locator("[name=confirm]").fill(pass);
    const key = await container.locator("code").innerText();
    await container.getByRole("checkbox").check();
    await container.getByRole("button", { name: "Confirmar cambio" }).click();
    return key;
  }
  await page.getByText("＋ Nueva carpeta").click();
  await page.getByLabel("Nombre de la carpeta").fill(marker);
  await page.getByRole("button", { name: "Crear carpeta" }).click();
  await expect(page.getByRole("button", { name: marker })).toBeVisible();
  const peer = await page.context().newPage();
  try {
    await peer.goto(page.url());
    await peer.getByLabel("Email corporativo").fill(email);
    await peer.getByLabel("Contraseña maestra", { exact: true }).fill(master);
    await peer.getByRole("button", { name: "Desbloquear bóveda" }).click();
    await expect(peer.getByRole("button", { name: marker })).toBeVisible();
    await page.getByText("＋ Nueva carpeta").click();
    await page.getByLabel("Nombre de la carpeta").fill("Segunda carpeta");
    await page.getByRole("button", { name: "Crear carpeta" }).click();
    await expect(page.getByRole("button", { name: "Segunda carpeta" })).toBeVisible();
    await peer.getByText("＋ Nueva carpeta").click();
    await peer.getByLabel("Nombre de la carpeta").fill("Cambio obsoleto");
    await peer.getByRole("button", { name: "Crear carpeta" }).click();
    await expect(peer.getByRole("dialog").getByRole("alert")).toContainText("otra pestaña");
    await peer.getByText("Cancelar").click();
    await peer.getByText("Sincronizar biblioteca").click();
    await expect(peer.getByRole("button", { name: "Segunda carpeta" })).toBeVisible();
    await expect(peer.getByRole("button", { name: "Cambio obsoleto" })).toHaveCount(0);
    console.log("PASS: Dos pestañas conservan la edición confirmada al sincronizar");
  } finally {
    await peer.close();
  }
  const openSecurity = async () => {
    await page.getByRole("button", { name: "Administración", exact: true }).click();
    await page.getByRole("button", { name: "Seguridad", exact: true }).click();
  };
  await openSecurity();
  await expect(page.getByText(/ocupados/)).toBeVisible();
  await page.getByText(/Cambiar maestra/).click();
  const next = randomUUID();
  const code = await change(page.locator("details").filter({ hasText: "Cambiar maestra" }), master, next);
  await expect(page.getByLabel("Email corporativo")).toBeVisible({ timeout: 15000 });
  await open(next);
  console.log("PASS: Rotación y lectura de la organización cifrada");
  await page.getByRole("button", { name: "Cerrar Sesión" }).click();
  const result = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (result.error) throw result.error;
  await page.route("**/auth/v1/otp*", (route) => route.fulfill({ json: {} }));
  await page.getByText("Usar clave de recuperación").click();
  await page.getByLabel("Correo de recuperación").fill(email);
  await page.getByText("Solicitar código por correo").click();
  await page.getByLabel("Código del correo").fill(result.data.properties.email_otp);
  const recovered = randomUUID();
  await change(page.locator("details").filter({ hasText: "Usar clave de recuperación" }), code, recovered);
  await expect(page.getByText(/Cambio confirmado/)).toBeVisible({ timeout: 15000 });
  await open(recovered);
  console.log("PASS: Recuperación con OTP local y nuevo acceso");
  await openSecurity();
  await page.getByText("Añadir autenticador").click();
  const secret = await page.locator("form:has([name=code]) code").innerText({ timeout: 5000 });
  await page.getByLabel("Código TOTP").fill(totp(secret));
  await page.getByRole("button", { name: "Verificar", exact: true }).click();
  await expect(page.getByText("Segundo factor verificado.")).toBeVisible();
  await page.getByRole("button", { name: "Actividad", exact: true }).click();
  await expect(page.getByText("Descarga autorizada").first()).toBeVisible();
  console.log("PASS: Alta TOTP y lectura de actividad tras el segundo factor");
}
