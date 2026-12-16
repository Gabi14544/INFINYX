import { test, expect } from "./test";
import { vaultFixture, login } from "./vault-fixture";
function tinyPdf() {
  let body = "%PDF-1.4\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 160 100] /Resources <<>> /Contents 4 0 R >>",
    "<< /Length 0 >>\nstream\nendstream",
  ];
  let table = "xref\n0 5\n0000000000 65535 f \n";
  for (const [index, value] of objects.entries()) {
    table += String(body.length).padStart(10, "0") + " 00000 n \n";
    body += index + 1 + " 0 obj\n" + value + "\nendobj\n";
  }
  return Buffer.from(body + table + "trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n" + body.length + "\n%%EOF\n");
}
test("authenticated PDF and PNG previews, unsupported content and clipboard", async ({ page }) => {
  const state = await vaultFixture(page, true);
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          if (!/^[a-f0-9]{64}$/.test(text)) throw Error();
        },
      },
    }),
  );
  await login(page);
  const png = Buffer.from(await page.evaluate(() => document.createElement("canvas").toDataURL().split(",")[1]!), "base64");
  const cases = [
    { name: "paper.pdf", mimeType: "application/pdf", buffer: tinyPdf() },
    { name: "image.png", mimeType: "image/png", buffer: png },
    { name: "example.bin", mimeType: "application/octet-stream", buffer: Buffer.from("example") },
  ];
  await page.getByText("Proteger Nuevo Documento").click();
  await page.locator("input[type=file]").first().setInputFiles(cases);
  await page.getByText("Cifrar 3 elementos").click();
  await page.getByText("Cerrar y ver en catálogo").click();
  for (const { name } of cases) {
    await page.getByLabel("Visualizar " + name).click();
    await page.getByText("Copiar huella").click();
    await expect(page.getByText("Copiada", { exact: true })).toBeVisible();
    await page.getByText("Ver contenido").click();
    if (name === "paper.pdf") {
      await page.getByLabel("Contraseña de descarga y eliminación", { exact: true }).fill(state.password);
      await page.getByText("Autorizar pestaña", { exact: true }).click();
      await expect(page.getByText("Primera página")).toBeVisible({ timeout: 18000 });
    }
    if (name === "example.bin") await expect(page.getByText("Formato sin vista previa.")).toBeVisible();
    else await expect(page.locator("canvas")).toBeVisible();
    await page.getByLabel("Cerrar modal").click();
  }
  expect(state.downloadCalls).toBe(3);
});
