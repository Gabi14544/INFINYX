import { expect, test, vi } from "vitest";
import { sharing } from "../supabase/functions/_shared/share";
const origin = "https://test.invalid";
const config = {
  url: origin,
  allowedOrigins: [origin],
  anonKey: "anon",
  serviceKey: "server",
  pepper: "1".repeat(40),
  cleanupKey: "2".repeat(40),
};
const link = crypto.randomUUID(),
  item = crypto.randomUUID();
const token = "a".repeat(64),
  proof = "b".repeat(64);
const request = (op: string, p: unknown, headers: Record<string, string> = {}) =>
  new Request(origin + "?op=" + op, {
    method: "POST",
    headers,
    body: JSON.stringify(p),
  });
test("configuración, orígenes, sesión y operaciones por rol", async () => {
  const api = vi.fn<typeof fetch>();
  expect(() => sharing("access", { ...config, pepper: config.cleanupKey })).toThrow();
  const handle = sharing("access", config, api);
  const cors = await handle(new Request(origin, { method: "OPTIONS", headers: { origin } }));
  expect(cors.status).toBe(204);
  expect(cors.headers.get("access-control-allow-origin")).toBe(origin);
  expect((await handle(request("status", { link }, { origin: "https://example.invalid" }))).status).toBe(403);
  expect((await handle(request("status", { link }))).status).toBe(403);
  expect((await handle(request("revoke", { link }))).status).toBe(400);
  expect((await handle(request("enter", { link, proof, code: "123" }))).status).toBe(400);
  expect((await handle(request("enter", []))).status).toBe(400);
  expect((await handle(request("get", { link, item: "/" }))).status).toBe(400);
  expect((await sharing("management", config, api)(request("list", {}))).status).toBe(403);
  expect(api).not.toHaveBeenCalled();
});
test("ninguna credencial original pasa a la RPC", async () => {
  const api = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ items: [] }));
  const response = await sharing(
    "access",
    config,
    api,
  )(request("enter", { link, proof, code: "01234567", password: "private" }, { origin }));
  const data = await response.json();
  expect(data.token).toMatch(/^[a-f0-9]{64}$/);
  expect(response.headers.get("cache-control")).toBe("no-store");
  const payload = JSON.parse(String(api.mock.calls[0]?.[1]?.body));
  expect(payload.token_hash).not.toBe(data.token);
  expect(payload.p.verifier).toHaveLength(64);
  for (const name of ["password", "code", "proof"]) expect(payload.p).not.toHaveProperty(name);
});
test.each([
  ["limited", 429],
  ["denied", 403],
  ["limit", 409],
  ["closed", 410],
] as const)("denegación %s antes de leer Storage", async (error, status) => {
  const api = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error }));
  expect((await sharing("access", config, api)(request("get", { link, item }, { "x-share-session": token }))).status).toBe(
    status,
  );
  expect(api).toHaveBeenCalledTimes(1);
});
test.each([17, 19])("cancelación de carga de longitud incorrecta %i", async (length) => {
  const api = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ bytes: 2 }));
  const req = new Request(origin + "?op=send&link=" + link + "&item=" + item, {
    method: "POST",
    headers: { "x-share-session": token },
    body: new Uint8Array(length),
  });
  expect((await sharing("access", config, api)(req)).status).toBe(400);
  expect(api).toHaveBeenCalledTimes(2);
  expect(JSON.parse(String(api.mock.calls[1]?.[1]?.body)).op).toBe("abort");
});
test("limpieza restringida a depósitos temporales y autorización interna", async () => {
  const api = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json([
        { bucket_id: "vault_files", name: "original" },
        { bucket_id: "vault_inbox", name: "entrega" },
      ]),
    )
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json([]));
  const clean = sharing("cleanup", config, api);
  const authorization = "Bearer " + config.cleanupKey;
  expect((await clean(request("", {}))).status).toBe(403);
  expect((await clean(request("", {}, { authorization, origin }))).status).toBe(403);
  expect(await (await clean(request("", {}, { authorization }))).json()).toEqual({ removed: 1 });
  expect(api.mock.calls[1]?.[0]).toBe(origin + "/storage/v1/object/vault_inbox");
});

test("se validan duración, permisos y tamaño antes de crear reservas", async () => {
  const { validateSelection, validateDelivery } = await import("../supabase/functions/_shared/request");
  const version = { id: item, bytes: 1, meta: "a".repeat(32) };
  const p = { minutes: 1440, revision: 0, files: 0, bytes: 0, title: "a".repeat(100), items: [version] };
  expect(() => validateSelection(p)).not.toThrow();
  for (const change of [
    { minutes: 1441 },
    { minutes: 0 },
    { items: [] },
    { files: 1 },
    { files: 21, bytes: 2 },
    { items: [version, version] },
    { files: 1, bytes: 1 },
  ]) {
    expect(() => validateSelection({ ...p, ...change })).toThrow();
  }
  const delivery = { ...version, wrapped: "k".repeat(512) };
  expect(() => validateDelivery(delivery)).not.toThrow();
  expect(() => validateDelivery({ ...delivery, bytes: 52428801 })).toThrow();
});
