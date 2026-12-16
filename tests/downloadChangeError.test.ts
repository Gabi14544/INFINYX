import { expect, it } from "vitest";
import { downloadChangeError } from "../src/features/security/downloadChangeError";

it.each([
  ["Acción inválida.", "vault-access"],
  ["Contraseña de autorización incorrecta.", "actual es incorrecta"],
  ["Conflicto de credenciales.", "otra sesión"],
  ["Sesión inválida o expirada.", "iniciar sesión"],
  ["Demasiados intentos. Espera un minuto.", "Espera un minuto"],
  ["Verifica el segundo factor y la configuración.", "segundo factor"],
  ["La bóveda está bloqueada.", "bloqueada"],
])("offers a specific correction for %s", (message, expected) => {
  expect(downloadChangeError(new Error(message))).toContain(expected);
});
it("avoids displaying untrusted server details or assuming a timed out change failed", () => {
  const message = downloadChangeError(new Error("private server data"));
  expect(message).toContain("Conserva ambas");
  expect(message).not.toContain("private");
  expect(downloadChangeError(undefined)).toBe(message);
});
