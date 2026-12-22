import { describe, expect, it } from "vitest";
import { decodeShareFragment, encodeShareFragment } from "../fragment";
import { newSecret } from "../keys";

describe("share fragment encoding", () => {
  it("encodes UUID + secret into a 64-char base64url token and round-trips", () => {
    const link = "550e8400-e29b-41d4-a716-446655440000";
    const secret = newSecret();
    const encoded = encodeShareFragment(link, secret);

    expect(encoded).toHaveLength(64);
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(encoded).not.toMatch(/[+/=]/);
    expect(decodeShareFragment(encoded)).toEqual({ link, secret });
  });

  it("normalizes uppercase hex input on encode", () => {
    const link = "550E8400-E29B-41D4-A716-446655440000";
    const secret = "A".repeat(64);
    const decoded = decodeShareFragment(encodeShareFragment(link, secret));
    expect(decoded.link).toBe(link.toLowerCase());
    expect(decoded.secret).toBe(secret.toLowerCase());
  });

  it("remains backwards compatible with legacy uuid.secret fragments", () => {
    const link = "550e8400-e29b-41d4-a716-446655440000";
    const secret = newSecret();
    expect(decodeShareFragment(`${link}.${secret}`)).toEqual({ link, secret });
  });

  it("rejects empty, malformed, and extra-segment fragments", () => {
    expect(() => decodeShareFragment("")).toThrow(/enlace completo/);
    expect(() => decodeShareFragment("secreto")).toThrow(/enlace completo/);
    expect(() => decodeShareFragment("a.b.c")).toThrow(/enlace completo/);
    expect(() => decodeShareFragment("a".repeat(63))).toThrow(/enlace completo/);
    expect(() => decodeShareFragment("!".repeat(64))).toThrow(/enlace completo/);
    expect(() => encodeShareFragment("not-a-uuid", "a".repeat(64))).toThrow();
    expect(() => encodeShareFragment("550e8400-e29b-41d4-a716-446655440000", "short")).toThrow();
  });
});
