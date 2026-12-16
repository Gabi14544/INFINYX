import { randomUUID } from "node:crypto";
import * as c from "../../src/core/crypto/vaultCrypto.ts";
export async function cleanupChecks({ ok, check, url, service, gateway, paths, a, b, docId, path, plaintext, sha256 }) {
  ok(
    await gateway(a.client, {
      action: "delete",
      documentId: docId,
      password: a.second,
    }),
    "authorized delete",
  );
  check(ok(await a.client.from("documents").select("id"), "post delete").length === 0, "Borrado autorizado elimina el documento");
  const deletedResponse = await fetch(`${url}/storage/v1/object/authenticated/vault_files/${path}?deletion-check=${randomUUID()}`, {
    headers: {
      apikey: service,
      Authorization: `Bearer ${service}`,
      "Cache-Control": "no-cache",
    },
  });
  check(!deletedResponse.ok, "Borrado autorizado elimina el ciphertext (lectura nueva sin caché)");
  const afterLogs = ok(await a.client.from("audit_logs").select("action,document_id"), "delete logs");
  check(
    afterLogs.some((x) => x.action === "DELETE" && x.document_id === null),
    "Auditoría sobrevive al borrado",
  );
  const batchIds = [];
  for (let i = 0; i < 2; i++) {
    const documentId = randomUUID();
    const ctx = { userId: a.id, documentId, versionNumber: 1 };
    const encrypted = await c.encryptBuffer(plaintext.buffer, a.key, ctx);
    const encryptedMetadata = await c.encryptMetadata(
      {
        name: `PrivateFolder/${i}.txt`,
        mimeType: "text/plain",
        size: plaintext.length,
        sha256,
      },
      a.key,
      ctx,
    );
    const storagePath = `${a.id}/${documentId}/${randomUUID()}.enc`;
    paths.push(storagePath);
    ok(
      await a.client.storage.from("vault_files").upload(storagePath, new Blob([encrypted.cipherBuffer]), {
        contentType: "application/octet-stream",
        cacheControl: "0",
      }),
      "batch fixture upload",
    );
    ok(
      await a.client.rpc("commit_vault_version", {
        p_document_id: documentId,
        p_version_number: 1,
        p_storage_path: storagePath,
        p_iv: encrypted.iv,
        p_metadata: encryptedMetadata,
      }),
      "batch fixture commit",
    );
    batchIds.push(documentId);
  }
  const rejected = await gateway(b.client, {
    action: "delete-batch",
    documentIds: batchIds,
    password: b.second,
  });
  check(!!rejected.error && rejected.error.context?.status === 404, "Borrado en lote cruzado rechazado antes de tocar objetos");
  const mixed = await gateway(a.client, {
    action: "delete-batch",
    documentIds: [batchIds[0], randomUUID()],
    password: a.second,
  });
  check(!!mixed.error && mixed.error.context?.status === 404, "Lote mixto inválido rechazado por completo");
  check(
    ok(await a.client.from("documents").select("id"), "batch preserved").length === 2,
    "Preflight fallido conserva todos los documentos propios",
  );
  const batchResult = ok(
    await gateway(a.client, {
      action: "delete-batch",
      documentIds: batchIds,
      password: a.second,
    }),
    "authorized batch delete",
  );
  check(batchResult.deletedIds.length === 2 && batchResult.failedIds.length === 0, "Gateway confirma ambos borrados del lote real");
  check(ok(await a.client.from("documents").select("id"), "batch empty").length === 0, "Catálogo queda vacío después del lote");
}
