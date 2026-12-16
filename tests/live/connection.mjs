export async function getService(url) {
  if (process.env.INFINYX_LOCAL_TEST === "1") {
    if (url !== "http://127.0.0.1:54321" || !process.env.LOCAL_TEST_SERVICE) throw Error("Local test configuration invalid.");
    return process.env.LOCAL_TEST_SERVICE;
  }
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw Error("Use an authorized staging URL and management token.");
  const ref = new URL(url).hostname.split(".")[0];
  const result = await fetch("https://api.supabase.com/v1/projects/" + ref + "/api-keys", {
    headers: { Authorization: "Bearer " + token },
  });
  if (!result.ok) throw Error("Management API rejected access.");
  const value = (await result.json()).find((k) => k.name === "service_role")?.api_key;
  if (!value) throw Error("Server test credentials unavailable.");
  return value;
}
