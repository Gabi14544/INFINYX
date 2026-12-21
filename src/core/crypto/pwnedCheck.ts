import { bufferToHex } from "./derivation";

export interface BreachCheckResult {
  breached: boolean;
  count: number;
  skipped?: boolean;
}

/**
 * k-anonymity breached password check against Have I Been Pwned Pwned Passwords API.
 * Only sends the first 5 uppercase hex chars of SHA-1 with padding enabled.
 * Fails open on offline/network errors and can be disabled via VITE_ENABLE_HIBP_CHECK=0.
 */
export async function checkBreachedPassword(
  password: string,
  request: typeof fetch = fetch,
  enabled = import.meta.env?.VITE_ENABLE_HIBP_CHECK !== "0",
): Promise<BreachCheckResult> {
  if (!enabled || !password) return { breached: false, count: 0, skipped: true };
  const encoded = new TextEncoder().encode(password);
  let sha1Hex: string;
  try {
    const digest = await crypto.subtle.digest("SHA-1", encoded);
    sha1Hex = bufferToHex(digest).toUpperCase();
  } finally {
    encoded.fill(0);
  }
  const prefix = sha1Hex.slice(0, 5);
  const suffix = sha1Hex.slice(5);
  try {
    const response = await request(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return { breached: false, count: 0, skipped: true };
    const text = await response.text();
    for (const line of text.split(/\r?\n/)) {
      const [candidate, rawCount] = line.split(":");
      if (candidate?.trim().toUpperCase() === suffix) {
        const count = Number.parseInt((rawCount ?? "").trim(), 10);
        if (Number.isFinite(count) && count > 0) return { breached: true, count };
      }
    }
    return { breached: false, count: 0 };
  } catch {
    return { breached: false, count: 0, skipped: true };
  }
}

export async function assertNotBreached(password: string, request?: typeof fetch, enabled?: boolean): Promise<void> {
  const result = await checkBreachedPassword(password, request, enabled);
  if (result.breached) {
    throw new Error("Esta contraseña aparece en filtraciones públicas conocidas. Elige otra más segura.");
  }
}
