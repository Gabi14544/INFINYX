import { beforeAll, vi } from "vitest";
import { createHandler, verifier } from "../supabase/functions/vault-access/handler";
import { sha256Hex } from "../supabase/functions/vault-access/protocol";
export const userId = "11111111-1111-4111-8111-111111111111";
export const documentId = "22222222-2222-4222-8222-222222222222";
export const versionId = "33333333-3333-4333-8333-333333333333";
export const password = "separate download password";
const salt = "ab".repeat(32);
let hash: string;
beforeAll(async () => {
  hash = await verifier(password, salt);
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
export function setup(
  options: {
    wrongOwner?: boolean;
    missingFactor?: boolean;
    conflict?: boolean;
    failDelete?: boolean;
    limited?: boolean;
    configured?: boolean;
    invalidSession?: boolean;
    failAudit?: boolean;
    missingOwner?: string;
    failDeleteFor?: string;
    badStoragePath?: boolean;
  } = {},
) {
  const calls: string[] = [];
  const issuedTokenHashes = new Set<string>();
  const fakeFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace("https://project.supabase.co", "");
    calls.push(path);
    if (path === "/auth/v1/user") return options.invalidSession ? json({}, 401) : json({ id: userId });
    if (path.endsWith("/rpc/vault_factor_ok")) return json(!options.missingFactor);
    if (path.endsWith("/rpc/reserve_vault_attempt")) return json(!options.limited);
    if (path.endsWith("/rpc/issue_vault_auth_token")) {
      const payload = JSON.parse(String(init?.body));
      issuedTokenHashes.add(payload.p_token_hash);
      return json(new Date(Date.now() + 600_000).toISOString());
    }
    if (path.endsWith("/rpc/validate_vault_auth_token")) {
      const payload = JSON.parse(String(init?.body));
      return json(issuedTokenHashes.has(payload.p_token_hash));
    }
    if (path.endsWith("/rpc/revoke_vault_auth_tokens")) {
      issuedTokenHashes.clear();
      return json(null);
    }
    if (path.startsWith("/rest/v1/vault_credentials") && init?.method === "PATCH")
      return json(options.conflict ? [] : [{ user_id: userId }]);
    if (path.startsWith("/rest/v1/vault_credentials"))
      return init?.method === "POST" ? json(null, 201) : json(options.configured === false ? [] : [{ salt, verifier: hash }]);
    if (path.startsWith("/rest/v1/document_versions?id="))
      return json([
        {
          document_id: documentId,
          storage_path: options.badStoragePath
            ? `${userId}/${documentId}/------------------------------------.enc`
            : `${userId}/${documentId}/44444444-4444-4444-8444-444444444444.enc`,
        },
      ]);
    if (path.startsWith("/rest/v1/documents?")) {
      const filter = new URL("https://fixture" + path).searchParams.get("id") ?? "";
      const requested = filter.startsWith("in.(") ? filter.slice(4, -1).split(",") : [filter.slice(3)];
      return json(options.wrongOwner ? [] : requested.filter((id) => id !== options.missingOwner).map((id) => ({ id })));
    }
    if (path.startsWith("/storage/v1/object/sign/"))
      return json({ signedURL: "/object/sign/vault_files/test.enc?token=test-only" });
    if (path.startsWith("/rest/v1/document_versions?document_id=")) {
      const id = new URL("https://fixture" + path).searchParams.get("document_id")!.slice(3);
      return json([
        {
          storage_path: options.badStoragePath
            ? `${userId}/${id}/not-a-valid-uuid.enc`
            : `${userId}/${id}/44444444-4444-4444-8444-444444444444.enc`,
        },
      ]);
    }
    if (path === "/storage/v1/object/vault_files") {
      const payload = JSON.parse(String(init?.body));
      return options.failDelete ||
        (options.failDeleteFor && payload.prefixes.some((p: string) => p.includes("/" + options.failDeleteFor + "/")))
        ? json({}, 503)
        : json([]);
    }
    if (path === "/rest/v1/audit_logs" && options.failAudit) return json({}, 503);
    if (path.startsWith("/rest/v1/rpc/") || path === "/rest/v1/audit_logs") return json(null);
    throw new Error(`Unexpected request: ${path}`);
  });
  const handler = createHandler(
    {
      url: "https://project.supabase.co",
      anonKey: "test-public",
      serviceKey: "test-server-only",
      allowedOrigins: ["https://app.example"],
    },
    fakeFetch as typeof fetch,
  );
  const call = (body: unknown, authorization = "Bearer test-session", origin = "https://app.example") =>
    handler(
      new Request("https://gateway.example", {
        method: "POST",
        headers: { authorization, origin },
        body: JSON.stringify(body),
      }),
    );
  return { call, calls, fakeFetch, handler, issuedTokenHashes, sha256Hex };
}
