import { type GatewayConfig, HEX_64, HttpError, UUID, equal, sha256Hex, validStoragePath, verifier } from "./protocol.ts";

export type ApiFn = <T>(path: string, method?: string, payload?: unknown, prefer?: string) => Promise<T>;
export type StoredCredential = { salt: string; verifier: string } | undefined;

export async function verifyPassword(api: ApiFn, userId: string, password: unknown, stored: StoredCredential): Promise<string> {
  if (typeof password !== "string" || password.length < 1 || password.length > 1024)
    throw new HttpError(400, "Contraseña inválida.");
  if (!stored || !equal(await verifier(password, stored.salt), stored.verifier)) {
    await api("/rest/v1/rpc/record_vault_failure", "POST", { p_user_id: userId });
    throw new HttpError(403, "Contraseña de autorización incorrecta.");
  }
  await api("/rest/v1/rpc/reset_vault_failures", "POST", { p_user_id: userId });
  return password;
}

export async function authorizeAction(api: ApiFn, userId: string, body: Record<string, unknown>, stored: StoredCredential): Promise<void> {
  const token = body.authToken;
  if (typeof token === "string") {
    if (!HEX_64.test(token)) throw new HttpError(403, "Autorización expirada o inválida.");
    const tokenHash = await sha256Hex(token);
    const valid = await api<boolean>("/rest/v1/rpc/validate_vault_auth_token", "POST", {
      p_user_id: userId,
      p_token_hash: tokenHash,
    });
    if (valid !== true) throw new HttpError(403, "Autorización expirada o inválida.");
    return;
  }
  await verifyPassword(api, userId, body.password, stored);
}

export async function handleDownload(api: ApiFn, config: GatewayConfig, userId: string, body: Record<string, unknown>) {
  if (typeof body.versionId !== "string" || !UUID.test(body.versionId)) throw new HttpError(400, "Versión inválida.");
  const versions = await api<Array<{ document_id: string; storage_path: string }>>(
    `/rest/v1/document_versions?id=eq.${body.versionId}&select=document_id,storage_path`,
  );
  const version = versions[0];
  if (!version) throw new HttpError(404, "Documento no disponible.");
  const documents = await api<Array<{ id: string }>>(
    `/rest/v1/documents?id=eq.${version.document_id}&user_id=eq.${userId}&deleting=eq.false&select=id`,
  );
  if (!documents.length || !validStoragePath(version.storage_path, userId, version.document_id))
    throw new HttpError(404, "Documento no disponible.");
  const result = await api<{ signedURL: string }>(`/storage/v1/object/sign/vault_files/${version.storage_path}`, "POST", {
    expiresIn: 30,
  });
  // Record permission granted, not an unverifiable claim that client decryption occurred.
  await api("/rest/v1/audit_logs", "POST", {
    user_id: userId,
    document_id: version.document_id,
    action: "DOWNLOAD_AUTHORIZED",
    details: { version_id: body.versionId },
  });
  const url = new URL(result.signedURL.startsWith("/object/") ? `/storage/v1${result.signedURL}` : result.signedURL, config.url);
  if (url.origin !== new URL(config.url).origin || !url.pathname.startsWith("/storage/v1/object/sign/"))
    throw new HttpError(503, "URL de descarga inválida.");
  return { url: url.href };
}

export async function handleDelete(api: ApiFn, userId: string, action: string, body: Record<string, unknown>) {
  const ids: unknown = action === "delete-batch" ? body.documentIds : [body.documentId];
  if (
    !Array.isArray(ids) ||
    ids.length < 1 ||
    ids.length > 50 ||
    ids.some((id) => typeof id !== "string" || !UUID.test(id)) ||
    new Set(ids).size !== ids.length
  ) {
    throw new HttpError(400, "Lista de documentos inválida (máximo 50).");
  }
  const documentIds = ids as string[];
  // Validate ownership of the ENTIRE request before changing anything.
  const documents = await api<Array<{ id: string }>>(
    documentIds.length === 1
      ? `/rest/v1/documents?id=eq.${documentIds[0]}&user_id=eq.${userId}&select=id`
      : `/rest/v1/documents?id=in.(${documentIds.join(",")})&user_id=eq.${userId}&select=id`,
  );
  if (documents.length !== documentIds.length || documents.some((doc) => !documentIds.includes(doc.id)))
    throw new HttpError(404, "Documento no disponible.");
  const deleteOne = async (documentId: string): Promise<void> => {
    await api("/rest/v1/rpc/begin_vault_delete", "POST", {
      p_user_id: userId,
      p_document_id: documentId,
    });
    const versions = await api<Array<{ storage_path: string }>>(
      `/rest/v1/document_versions?document_id=eq.${documentId}&select=storage_path`,
    );
    const paths = versions.map((v) => v.storage_path);
    if (paths.some((path) => !validStoragePath(path, userId, documentId)))
      throw new HttpError(503, "Rutas de almacenamiento inválidas.");
    if (paths.length)
      await api("/storage/v1/object/vault_files", "DELETE", {
        prefixes: paths,
      });
    // A failed Storage deletion never removes metadata or records successful deletion.
    await api("/rest/v1/rpc/finish_vault_delete", "POST", {
      p_user_id: userId,
      p_document_id: documentId,
    });
  };
  if (action === "delete") {
    await deleteOne(documentIds[0]!);
    return { ok: true };
  }
  const deletedIds: string[] = [];
  const failedIds: string[] = [];
  for (const id of documentIds) {
    try {
      await deleteOne(id);
      deletedIds.push(id);
    } catch {
      failedIds.push(id);
    }
  }
  return { ok: true, deletedIds, failedIds };
}
