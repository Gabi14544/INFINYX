import { randomUUID } from "node:crypto";
import * as c from "../../src/core/crypto/vaultCrypto.ts";
export async function prepareUsers({ users, options, admin, ok, check, url, anon, createClient, paths, gateway }) {
  for (let i = 0; i < 2; i++) {
    const email = `security-check-${randomUUID()}@example.invalid`;
    const master = "Master test " + randomUUID();
    const password = await c.deriveAuthPassword(email, master);
    const created = ok(
      await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      }),
      "create test user",
    );
    users.push({ id: created.user.id, master, password, email });
  }
  for (const user of users) {
    user.client = createClient(url, anon, options);
    ok(
      await user.client.auth.signInWithPassword({
        email: user.email,
        password: user.password,
      }),
      "login",
    );
    const profile = ok(await user.client.from("profiles").select("id,vault_salt").single(), "profile");
    check(profile.id === user.id && /^[a-f0-9]{64}$/.test(profile.vault_salt), "Perfil propio y sal aleatoria disponibles");
    user.key = await c.deriveKey(user.master, new Uint8Array(c.hexToBuffer(profile.vault_salt)));
    user.second = "Separate test " + randomUUID();
    const initial = ok(await gateway(user.client, { action: "status" }), "gateway status");
    check(initial.configured === false, "Gateway activo sin verificador previo");
    ok(await gateway(user.client, { action: "setup", password: user.second }), "setup second password");
    check(
      ok(await gateway(user.client, { action: "status" }), "status configured").configured === true,
      "Contraseña adicional configurada en servidor",
    );
  }
  const [a, b] = users;
  const docId = randomUUID();
  const context = { userId: a.id, documentId: docId, versionNumber: 1 };
  const plaintext = new TextEncoder().encode("INFINYX real integration test " + randomUUID());
  const sha256 = await c.computeSHA256(plaintext.buffer);
  const metadata = await c.encryptMetadata(
    {
      name: "integration-private.txt",
      mimeType: "text/plain",
      size: plaintext.length,
      sha256,
    },
    a.key,
    context,
  );
  const enc = await c.encryptBuffer(plaintext.buffer, a.key, context);
  const path = `${a.id}/${docId}/${randomUUID()}.enc`;
  paths.push(path);
  ok(
    await a.client.storage.from("vault_files").upload(path, new Blob([enc.cipherBuffer], { type: "application/octet-stream" }), {
      contentType: "application/octet-stream",
      cacheControl: "0",
    }),
    "encrypted upload",
  );
  const versionId = ok(
    await a.client.rpc("commit_vault_version", {
      p_document_id: docId,
      p_version_number: 1,
      p_storage_path: path,
      p_iv: enc.iv,
      p_metadata: metadata,
    }),
    "atomic commit",
  );
  check(typeof versionId === "string", "Subida real y commit transaccional");
  return { a, b, docId, versionId, context, enc, path, plaintext, sha256 };
}
