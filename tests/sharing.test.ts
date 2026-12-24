import { expect, test } from "vitest";
import { computeSHA256 } from "../src/core/crypto/vaultCrypto";
import { linkKeys, mailbox, newCode, newSecret, open, receiverKey, senderKey } from "../src/core/crypto/sharing/keys";
import { decryptFile, encryptFile, pack, safeName, unpack } from "../src/core/crypto/sharing/content";
import { compare, type Version } from "../src/features/comparison/model";
import { remaining } from "../src/features/sharing/api";

const link = crypto.randomUUID(),
  id = crypto.randomUUID();
const bytes = new TextEncoder().encode("abc").buffer;
const info = { name: "prueba.txt", size: 3, version: 2, hash: await computeSHA256(bytes) };

test("SHA-256 compara bytes entre documentos, ignora nombres y detecta entradas inválidas", () => {
  const a = { id, hash: info.hash } as Version;
  expect(a.hash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  expect(compare(a, a)).toBe("same");
  expect(compare(a, { ...a, id: "b", name: "otra", hash: a.hash.toUpperCase() })).toBe("equal");
  expect(compare(a, { ...a, id: "b", hash: "0".repeat(64) })).toBe("different");
  expect(compare(a, { ...a, id: "b", hash: "" })).toBe("invalid");
});
test("tiempo de servidor y límites", () => {
  expect(remaining("1970-01-02T00:00:00Z", 0)).toBe("24:00:00");
  expect(remaining("1970-01-01T00:00:01Z", 2000)).toBe("00:00:00");
});
test("código y claves independientes por enlace", async () => {
  const secret = newSecret();
  expect(newCode()).toMatch(/^\d{8}$/);
  const a = await linkKeys(link, secret);
  expect(a.key.extractable).toBe(false);
  expect(a.proof).not.toBe(secret);
  expect((await linkKeys(link, secret)).proof).toBe(a.proof);
  expect((await linkKeys(id, secret)).proof).not.toBe(a.proof);
  await expect(linkKeys(link, "x")).rejects.toThrow();
  await expect(open(a.key, "test", "invalid")).rejects.toThrow();
});
test("las copias autentican identidad, versión, tamaño y hash antes de devolver bytes", async () => {
  const { key } = await linkKeys(link, newSecret());
  const { meta, file } = await pack(key, link, id, info);
  expect(meta).not.toContain(info.name);
  expect((await pack(key, link, id, info)).file.iv).not.toEqual(file.iv);
  const row = { id, size: 3, meta };
  expect(await unpack(key, link, row)).toEqual(file);
  await expect(unpack(key, "otro", row)).rejects.toThrow();
  await expect(unpack(key, link, { ...row, size: 4 })).rejects.toThrow();
  const encrypted = await encryptFile(key, file, bytes);
  expect(await decryptFile(key, file, encrypted)).toEqual(bytes);
  expect(() => encryptFile(key, file, new ArrayBuffer(0))).toThrow();
  await expect(decryptFile(key, file, encrypted.slice(1))).rejects.toThrow();
  await expect(decryptFile(key, { ...file, version: 1 }, encrypted)).rejects.toThrow();
  await expect(decryptFile(key, { ...file, hash: "" }, encrypted)).rejects.toThrow(/integridad/);
  new Uint8Array(encrypted)[0] ^= 1;
  await expect(decryptFile(key, file, encrypted)).rejects.toThrow();
});
test("cada entrega requiere la clave privada de su bóveda y el identificador exacto", async () => {
  const { key } = await linkKeys(link, newSecret());
  const vault = (await linkKeys(id, newSecret())).key;
  const { recipient, sealed } = await mailbox(link, vault, key);
  const sent = await senderKey(link, id, key, recipient);
  const { file, meta } = await pack(sent.key, link, id, info);
  const delivery = { id, link, sealed, wrapped: sent.wrapped };
  await expect(receiverKey(key, delivery)).rejects.toThrow();
  await expect(receiverKey(vault, { ...delivery, id: link })).rejects.toThrow();
  await expect(unpack(key, link, { id, size: 3, meta })).rejects.toThrow();
  const recv = await receiverKey(vault, delivery);
  const verified = await unpack(recv, link, { id, size: 3, meta });
  expect(await decryptFile(recv, verified, await encryptFile(sent.key, file, bytes))).toEqual(bytes);
});
test.each(["..", " ", "a/b", "a\\b", "\u202efdp.exe", "\u0000", "a".repeat(1025)])("rechaza nombres inseguros %#", (input) => {
  expect(() => safeName(input)).toThrow();
});
