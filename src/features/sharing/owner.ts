import { supabase } from "../../shared/lib/supabase";
import { activeVault } from "../vault/stores/vaultSession";
import { call } from "./api";
import { open } from "../../core/crypto/sharing/keys";
export type Link = {
  id: string;
  title: string;
  created: string;
  issued: string | null;
  expires: string | null;
  state: "preparing" | "active" | "expired" | "revoked" | "error";
  visits: number;
  downloads: number;
  files: number;
  bytes: number;
  versions: string[];
  received: number;
  used: number;
  size: number;
};
export type Delivery = {
  id: string;
  link: string;
  expires: string;
  delivered: string;
  meta: string;
  wrapped: string;
  sealed: string;
  size: number;
};
export type Overview = { links: Link[]; inbox: Delivery[]; now: string; offset?: number };
export async function manage<T = unknown>(
  action: string,
  p: Record<string, unknown>,
  opts: { body?: ArrayBuffer; size?: number; signal?: AbortSignal } = {},
) {
  const { check, user } = activeVault();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  check();
  if (!session || session.user.id !== user.id) throw Error("Volvé a iniciar sesión.");
  const result = await call<T>(action, p, { ...opts, owner: session.access_token });
  check();
  return result;
}
export async function overview() {
  const { check, vaultKey } = activeVault();
  const data = await manage<Overview>("list", {});
  data.offset = Date.parse(data.now) - Date.now();
  await Promise.all(
    data.links.map(async (link) => {
      const name = await open(vaultKey, "title/" + link.id, link.title).catch(() => null);
      link.title = typeof name === "string" ? name : "Nombre no disponible";
    }),
  );
  check();
  return data;
}
