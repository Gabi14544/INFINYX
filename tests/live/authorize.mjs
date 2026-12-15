import * as c from "../../src/core/crypto/vaultCrypto.ts";
export async function authorize({
  users,
  options,
  admin,
  ok,
  check,
  url,
  anon,
  createClient,
  gateway,
  a,
  b,
  docId,
  versionId,
  context,
  enc,
  path,
  plaintext,
  sha256,
}) {
  const own = ok(await a.client.from("document_versions").select("*").eq("id", versionId), "read own metadata");
  check(
    own.length === 1 && !("sha256_hash" in own[0]) && !JSON.stringify(own).includes("integration-private.txt"),
    "Metadatos sensibles cifrados en PostgREST",
  );
  const decoded = await c.decryptMetadata(own[0].encrypted_metadata, a.key, context);
  check(decoded.sha256 === sha256 && decoded.name === "integration-private.txt", "Metadatos recuperados con la clave de bóveda");
  check(ok(await b.client.from("documents").select("id"), "other docs").length === 0, "Usuario B no ve documentos de A");
  check(ok(await b.client.from("document_versions").select("id"), "other versions").length === 0, "Usuario B no ve versiones de A");
  for (const user of users) {
    const read = await user.client.storage.from("vault_files").download(path);
    check(!!read.error, "Storage rechaza lectura directa incluso con sesión");
    await user.client.storage.from("vault_files").remove([path]);
    const preserved = await admin.storage.from("vault_files").download(path);
    check(!preserved.error, "Storage conserva el objeto tras borrado directo no autorizado");
  }
  check(!!(await a.client.from("documents").delete().eq("id", docId)).error, "PostgREST bloquea el borrado directo");
  check(!!(await a.client.from("vault_credentials").select("*")).error, "Verificador inaccesible al cliente");
  check(
    !!(await a.client.from("audit_logs").insert({ user_id: a.id, document_id: docId, action: "FAKE" })).error,
    "Cliente no puede falsificar auditoría",
  );
  check(!!(await a.client.rpc("reserve_vault_attempt", { p_user_id: a.id })).error, "Cliente no puede manipular el limitador");
  const publicClient = createClient(url, anon, options);
  check(!!(await publicClient.from("documents").select("id")).error, "Sin sesión no hay acceso a las tablas");
  const badPassword = await gateway(a.client, {
    action: "download",
    versionId,
    password: "incorrect second password",
  });
  check(!!badPassword.error && badPassword.error.context?.status === 403, "Gateway rechaza contraseña adicional incorrecta");
  const crossed = await gateway(b.client, {
    action: "download",
    versionId,
    password: b.second,
  });
  check(!!crossed.error && crossed.error.context?.status === 404, "Gateway rechaza descarga cruzada entre usuarios");
  const crossedDelete = await gateway(b.client, {
    action: "delete",
    documentId: docId,
    password: b.second,
  });
  check(!!crossedDelete.error && crossedDelete.error.context?.status === 404, "Gateway rechaza borrado cruzado entre usuarios");
  const authorized = ok(
    await gateway(a.client, {
      action: "download",
      versionId,
      password: a.second,
    }),
    "authorized download",
  );
  const response = await fetch(authorized.url);
  check(response.ok, "URL firmada permite descargar ciphertext");
  const ciphertext = await response.arrayBuffer();
  const restored = await c.decryptBuffer(ciphertext, a.key, enc.iv, context);
  check(Buffer.from(restored).equals(Buffer.from(plaintext)), "Archivo descargado idéntico al original tras descifrar");
  const logs = ok(await a.client.from("audit_logs").select("action,details"), "audit logs");
  check(
    logs.some((x) => x.action === "UPLOAD") && logs.some((x) => x.action === "DOWNLOAD_AUTHORIZED"),
    "Auditoría real generada por servidor",
  );
  check(
    !JSON.stringify(logs).includes("integration-private.txt") && !JSON.stringify(logs).includes(sha256),
    "Auditoría sin nombre ni hash del archivo",
  );
  let rateLimited = false;
  for (let i = 0; i < 32; i++) {
    const result = await gateway(a.client, {
      action: "verify",
      password: a.second,
    });
    if (result.error) {
      check(result.error.context?.status === 429, "Límite de intentos persistente responde 429");
      rateLimited = true;
      break;
    }
  }
  check(rateLimited, "El limitador no puede eludirse entre invocaciones");
  ok(await admin.from("vault_rate_limits").delete().eq("user_id", a.id), "reset fixture rate");
  // Allow expiry to be observed without extending signed URL lifetime.
  const token = authorized.url.split("token=")[1];
  let expiry = 0;
  if (token) {
    try {
      expiry = JSON.parse(Buffer.from(decodeURIComponent(token).split(".")[1], "base64url").toString()).exp * 1000;
    } catch {}
  }
  if (expiry && expiry - Date.now() < 35000) {
    await new Promise((resolve) => setTimeout(resolve, Math.max(0, expiry - Date.now() + 2000)));
    check(!(await fetch(authorized.url)).ok, "La URL firmada expira y deja de permitir descargas");
  }
}
