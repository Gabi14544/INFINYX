export * from "./derivation.ts";
import { bufferToHex, hexToBuffer, base64ToBuffer, bufferToBase64, MAX_VAULT_FILE_SIZE_BYTES } from "./derivation.ts";
const IV_BYTES = 12;
export interface VaultEncryptionContext {
  userId: string;
  documentId: string;
  versionNumber: number;
  purpose?: "content" | "metadata";
}
export function buildAdditionalData(ctx: VaultEncryptionContext): Uint8Array<ArrayBuffer> {
  if (!ctx.userId || !ctx.documentId || !Number.isSafeInteger(ctx.versionNumber) || ctx.versionNumber < 1) {
    throw new Error("Contexto de cifrado inválido.");
  }
  return new TextEncoder().encode(
    JSON.stringify(["infinyx", 2, ctx.userId, ctx.documentId, ctx.versionNumber, ctx.purpose ?? "content"]),
  );
}
export async function encryptBuffer(
  data: ArrayBuffer,
  key: CryptoKey,
  context: VaultEncryptionContext,
): Promise<{ cipherBuffer: ArrayBuffer; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: buildAdditionalData(context),
      tagLength: 128,
    },
    key,
    data,
  );
  return { cipherBuffer, iv: bufferToHex(iv.buffer) };
}
export async function decryptBuffer(
  cipherBuffer: ArrayBuffer,
  key: CryptoKey,
  ivString: string,
  context: VaultEncryptionContext,
): Promise<ArrayBuffer> {
  const iv = hexToBuffer(ivString);
  if (iv.byteLength !== IV_BYTES || cipherBuffer.byteLength < 16) throw new Error("Formato cifrado inválido.");
  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: buildAdditionalData(context),
      tagLength: 128,
    },
    key,
    cipherBuffer,
  );
}
export async function computeSHA256(data: ArrayBuffer): Promise<string> {
  return bufferToHex(await crypto.subtle.digest("SHA-256", data));
}
export interface FolderMetadata {
  kind: "folder";
  fileCount: number;
  originalSize: number;
}
export interface FileMetadata {
  folder?: FolderMetadata;
  name: string;
  mimeType: string;
  size: number;
  sha256: string;
}
export async function encryptMetadata(metadata: FileMetadata, key: CryptoKey, context: VaultEncryptionContext): Promise<string> {
  const { cipherBuffer, iv } = await encryptBuffer(new TextEncoder().encode(JSON.stringify(metadata)).buffer, key, {
    ...context,
    purpose: "metadata",
  });
  return `v2:${iv}:${bufferToBase64(cipherBuffer)}`;
}
export async function decryptMetadata(value: string, key: CryptoKey, context: VaultEncryptionContext): Promise<FileMetadata> {
  const [format, iv, encoded, extra] = value.split(":");
  if (format !== "v2" || !iv || !encoded || extra !== undefined || value.length > 32_768)
    throw new Error("Metadatos cifrados inválidos.");
  const plain = await decryptBuffer(base64ToBuffer(encoded), key, iv, {
    ...context,
    purpose: "metadata",
  });
  const data: unknown = JSON.parse(new TextDecoder().decode(plain));
  if (
    typeof data !== "object" ||
    data === null ||
    !("name" in data) ||
    typeof data.name !== "string" ||
    !data.name ||
    data.name.length > 1024 ||
    !("mimeType" in data) ||
    typeof data.mimeType !== "string" ||
    data.mimeType.length > 255 ||
    !("size" in data) ||
    typeof data.size !== "number" ||
    !Number.isSafeInteger(data.size) ||
    data.size < 1 ||
    data.size > MAX_VAULT_FILE_SIZE_BYTES ||
    !("sha256" in data) ||
    typeof data.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.sha256)
  )
    throw new Error("Metadatos descifrados inválidos.");
  let folder: FolderMetadata | undefined;
  if ("folder" in data) {
    const f = data.folder;
    if (
      !f ||
      typeof f !== "object" ||
      !("kind" in f) ||
      f.kind !== "folder" ||
      !("fileCount" in f) ||
      typeof f.fileCount !== "number" ||
      !Number.isSafeInteger(f.fileCount) ||
      f.fileCount < 1 ||
      f.fileCount > 500 ||
      !("originalSize" in f) ||
      typeof f.originalSize !== "number" ||
      !Number.isSafeInteger(f.originalSize) ||
      f.originalSize < 0 ||
      f.originalSize > MAX_VAULT_FILE_SIZE_BYTES ||
      data.mimeType !== "application/zip" ||
      data.name.includes("/") ||
      data.name.includes("\\")
    )
      throw new Error("Metadatos de carpeta inválidos.");
    folder = {
      kind: "folder",
      fileCount: f.fileCount,
      originalSize: f.originalSize,
    };
  }
  return {
    name: data.name,
    mimeType: data.mimeType,
    size: data.size,
    sha256: data.sha256,
    ...(folder ? { folder } : {}),
  };
}
