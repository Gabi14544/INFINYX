import { test, expect } from "./test";
import { email, master, login, vaultFixture } from "./vault-fixture";

for (const kind of ["masked", "explicit"]) {
  test(`confirmed account gets neutral anti-enumeration response (${kind})`, async ({ page }) => {
    await vaultFixture(page);
    let requests = 0;
    await page.route("**/auth/v1/signup*", async (route) => {
      requests++;
      expect(route.request().postDataJSON().email).toBe(email);
      return kind === "masked"
        ? route.fulfill({ json: { id: "masked", email, identities: [] } })
        : route.fulfill({ status: 422, json: { code: 422, error_code: "user_already_exists", msg: "User already registered" } });
    });
    await page.goto("/acceso?registro");
    await page.getByLabel("Email corporativo").fill(email.toUpperCase());
    const password = page.getByLabel("Contraseña maestra", { exact: true });
    await password.fill(master);
    await page.getByRole("button", { name: "Crear mi bóveda" }).click();
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("Si el correo es elegible");
    await expect(page.getByLabel("Código de confirmación")).toBeVisible();
    await page.getByRole("button", { name: "Ya tengo cuenta. Iniciar sesión" }).click();
    await expect(page.getByRole("tab", { name: "Iniciar Sesión" })).toHaveAttribute("aria-selected", "true");
    await expect(page).not.toHaveURL(/registro/);
    await page.getByLabel("Email corporativo").fill(email);
    await password.fill(master);
    await page.getByRole("button", { name: "Desbloquear bóveda" }).click();
    await expect(page.getByRole("heading", { name: "Documentos protegidos" })).toBeVisible();
    expect(requests).toBe(1);
  });
}

test("download password change gives actionable feedback for each failed step", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await login(page);
  await page.getByRole("button", { name: "Administración", exact: true }).click();
  await page.getByRole("button", { name: "Seguridad", exact: true }).click();
  await page.getByText("Cambiar contraseña de descarga").click();
  const panel = page.locator(".password-options");
  const submit = panel.getByRole("button", { name: "Confirmar cambio" });
  const current = panel.locator("[name=current]");
  const next = panel.locator("[name=next]");
  const confirm = panel.locator("[name=confirm]");
  const error = panel.getByRole("alert");
  const original = state.password;
  const replacement = "different and long test password";
  await submit.click();
  await expect(error).toContainText("actual");
  await current.fill(original);
  for (const [value, repeat, feedback] of [
    ["corta", "corta", "15"],
    [original, original, "distinta de la actual"],
    [replacement, "other", "no coincide"],
    [master, master, "maestra"],
  ]) {
    await next.fill(value);
    await confirm.fill(repeat);
    await submit.click();
    await expect(error).toContainText(feedback);
  }
  await current.fill("incorrect");
  await next.fill(replacement);
  await confirm.fill(replacement);
  await submit.click();
  await expect(error).toContainText("actual es incorrecta");
  await current.fill(original);
  await page.route("**/functions/v1/vault-access", (r) => r.fulfill({ status: 400, json: { error: "Acción inválida." } }), {
    times: 1,
  });
  await submit.click();
  await expect(error).toContainText("vault-access");
  expect(state.password).toBe(original);
  await submit.click();
  await expect(panel.getByRole("status")).toContainText("actualizada");
  await expect(error).toHaveCount(0);
  expect(state.password).toBe(replacement);
  for (const input of [current, next, confirm]) await expect(input).toHaveValue("");
});
