import { beforeAll, beforeEach, vi } from "vitest";
import type { DocumentRow, DocumentVersionRow } from "../../../../shared/types";
import { deriveKey } from "../../../../core/crypto/vaultCrypto";
import { clearSensitiveState } from "../../../../shared/lib/sensitiveState";
const fake = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  upload: vi.fn(),
  access: vi.fn(),
  rows: [] as DocumentRow[],
  pageReads: [] as number[][],
  versionReads: [] as string[][],
  versions: [] as DocumentVersionRow[],
  state: {
    user: { id: "11111111-2222-4333-8444-555555555555" },
    session: { access_token: "fixture" },
    vaultKey: null as CryptoKey | null,
  },
}));
vi.mock("../../../../shared/lib/supabase", () => ({
  supabase: {
    from: fake.from,
    rpc: fake.rpc,
    storage: { from: () => ({ upload: fake.upload }) },
  },
}));
vi.mock("../../../../shared/lib/vaultAccess", () => ({
  vaultAccess: fake.access,
}));
vi.mock("../../../auth/stores/useAuthStore", () => ({
  useAuthStore: { getState: () => fake.state },
}));
let key: CryptoKey;
beforeAll(async () => {
  key = await deriveKey("Batch test master passphrase", new Uint8Array(32).fill(42));
});
beforeEach(() => {
  vi.clearAllMocks();
  clearSensitiveState();
  fake.state.vaultKey = key;
  fake.rows = [];
  fake.pageReads = [];
  fake.versionReads = [];
  fake.versions = [];
  fake.upload.mockResolvedValue({ error: null });
  fake.rpc.mockImplementation(async (_name, args) => {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (!fake.rows.some((r) => r.id === args.p_document_id))
      fake.rows.push({
        id: args.p_document_id,
        user_id: fake.state.user.id,
        deleting: false,
        created_at: now,
        updated_at: now,
      });
    fake.versions.push({
      id,
      document_id: args.p_document_id,
      version_number: args.p_version_number,
      storage_path: args.p_storage_path,
      iv: args.p_iv,
      encrypted_metadata: args.p_metadata,
      created_at: now,
    });
    return { data: id, error: null };
  });
  fake.from.mockImplementation((table: string) =>
    table === "documents"
      ? {
          select: () => ({
            eq: () => ({
              order: () => ({
                order: () => ({
                  range: async (from: number, to: number) => {
                    fake.pageReads.push([from, to]);
                    return { data: fake.rows.slice(from, to + 1), error: null };
                  },
                }),
              }),
            }),
          }),
        }
      : {
          select: () => ({
            in: (_column: string, ids: string[]) => ({
              order: async () => {
                fake.versionReads.push(ids);
                return {
                  data: fake.versions.filter((v) => ids.includes(v.document_id)),
                  error: null,
                };
              },
            }),
          }),
        },
  );
  fake.access.mockImplementation(async (_action, _password, body) => ({
    ok: true,
    deletedIds: body.documentIds,
    failedIds: [],
  }));
});
const doc = (id: string) => ({
  id,
  name: id,
  mimeType: null,
  createdAt: "",
  updatedAt: "",
  latestVersion: null,
  versionCount: 0,
});

export { fake, doc, key };
