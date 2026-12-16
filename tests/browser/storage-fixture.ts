import type { Page, Request } from "@playwright/test";

const prefix = "https://test-project.supabase.co/storage/v1/object/vault_files/";

// La intercepción de WebKit puede omitir el Blob de un formulario multipart.
// Conservamos sus bytes antes de fetch sin sustituir la petición ni el cifrado.
export async function storageReader(page: Page) {
  const pending = new Map<string, Buffer>();
  if (page.context().browser()?.browserType().name() === "webkit") {
    await page.exposeFunction("recordTestUpload", (url: string, data: number[]) => {
      pending.set(url, Buffer.from(data));
    });
    await page.addInitScript((prefix) => {
      const send = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url.startsWith(prefix) && init?.body instanceof FormData) {
          for (const value of init.body.values()) {
            if (value instanceof Blob) {
              const bytes = new Uint8Array(await value.arrayBuffer());
              await Reflect.get(window, "recordTestUpload")(url, Array.from(bytes));
            }
          }
        }
        return send(input, init);
      };
    }, prefix);
  }

  return async (request: Request) => {
    const bytes = request.postDataBuffer();
    const type = request.headers()["content-type"] ?? "";
    const original = pending.get(request.url());
    pending.delete(request.url());
    let cipher = bytes;
    if (bytes?.length && type.startsWith("multipart/form-data")) {
      const form = await new Response(new Uint8Array(bytes), { headers: { "Content-Type": type } }).formData();
      const file = Array.from(form.values()).find((v) => v instanceof Blob);
      cipher = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : null;
    }
    if (!cipher?.length && original?.length) return original;
    if (!cipher?.length) throw new Error("Storage no recibió los bytes del documento cifrado.");
    if (original && !cipher.equals(original)) throw new Error("El contenido interceptado difiere del Blob enviado.");
    return cipher;
  };
}
