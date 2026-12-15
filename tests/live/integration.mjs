import { getService } from "./connection.mjs";
import { prepareUsers } from "./prepareUsers.mjs";
import { authorize } from "./authorize.mjs";
import { cleanupChecks } from "./cleanupChecks.mjs";
import { localGateway } from "./localGateway.mjs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(new URL("../../package.json", import.meta.url));
const { createClient } = require("@supabase/supabase-js");
// Explicit remote integration test: creates two temporary confirmed users, sends no emails,
// and removes only its own fixtures. Never run implicitly from CI or the default unit suite.
const url = process.env.VITE_SUPABASE_URL;
const anon = process.env.VITE_SUPABASE_ANON_KEY;
const service = await getService(url);
const options = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
};
const admin = createClient(url, service, options);
const localHandler = await localGateway({ url, anon, service });
const users = [];
const paths = [];
let assertions = 0;
function check(value, label) {
  assert(value, label);
  assertions++;
  console.log("PASS:", label);
}
function ok(result, label) {
  if (result.error)
    throw new Error(
      label +
        ": " +
        result.error.message +
        ` [HTTP ${result.status ?? result.error.context?.status ?? "?"}; code ${result.error.code ?? result.error.name ?? "?"}]`,
    );
  return result.data;
}
async function gateway(client, body) {
  if (!localHandler)
    return client.functions.invoke("vault-access", {
      body,
      headers: { Origin: "http://127.0.0.1:5173" },
    });
  const { data } = await client.auth.getSession();
  const response = await localHandler(
    new Request(url + "/functions/v1/vault-access", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${data.session?.access_token ?? anon}`,
        Origin: "http://127.0.0.1:5173",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }),
  );
  const payload = await response.clone().json();
  return response.ok ? { data: payload, error: null } : { data: null, error: { message: payload.error, context: response } };
}

try {
  const { a, b, docId, versionId, context, enc, path, plaintext, sha256 } = await prepareUsers({
    users,
    options,
    admin,
    ok,
    check,
    url,
    anon,
    createClient,
    paths,
    gateway,
  });
  await authorize({
    users,
    options,
    admin,
    ok,
    check,
    url,
    anon,
    createClient,
    paths,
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
  });
  await cleanupChecks({ ok, check, url, service, gateway, paths, a, b, docId, path, plaintext, sha256 });
  console.log("LIVE_CHECKS_PASSED=" + assertions);
} catch (error) {
  console.error("LIVE_CHECK_FAILED:", error.message);
  process.exitCode = 1;
} finally {
  if (paths.length) {
    const result = await admin.storage.from("vault_files").remove(paths);
    if (result.error) {
      console.error("CLEANUP_STORAGE_FAILED");
      process.exitCode = 1;
    }
  }
  for (const user of users) {
    const result = await admin.auth.admin.deleteUser(user.id);
    if (result.error) {
      console.error("CLEANUP_USER_FAILED");
      process.exitCode = 1;
    }
  }
  console.log("Cuentas temporales retiradas:", users.length);
}
