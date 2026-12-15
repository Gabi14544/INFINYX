import { afterEach, expect, it, vi } from "vitest";
import { confirmUpload } from "../src/features/vault/archive/conflicts";
import { computeSHA256 } from "../src/core/crypto/vaultCrypto";
import { formatSize, formatDate, formatDateTime, shortHash } from "../src/features/vault/utils/formatters";
import { useThemeStore } from "../src/shared/stores/useThemeStore";
import { registerSensitiveCleanup, clearSensitiveState, sensitiveGeneration } from "../src/shared/lib/sensitiveState";
import type { VaultDocument } from "../src/shared/types";
const item = { file: new File(["content"], "report.txt"), logicalName: "report.txt" };
const doc = { name: item.logicalName, versionCount: 1, latestVersion: null } as VaultDocument;
const { signal } = new AbortController();
afterEach(() => {
  vi.unstubAllGlobals();
});
it("confirms versions, preserves new names and refuses invalid alternatives", async () => {
  expect(await confirmUpload(item, [], signal)).toBe(item);
  vi.stubGlobal("confirm", () => true);
  expect(await confirmUpload(item, [doc], signal)).toBe(item);
  vi.stubGlobal("confirm", () => false);
  vi.stubGlobal("prompt", () => "  next.txt  ");
  expect((await confirmUpload(item, [doc], signal)).logicalName).toBe("next.txt");
  for (const name of ["../0", "a\\b", item.logicalName, null, "  "]) {
    vi.stubGlobal("prompt", () => name);
    await expect(confirmUpload(item, [doc], signal)).rejects.toThrow("válido");
  }
  const confirm = vi.fn();
  vi.stubGlobal("confirm", confirm);
  await expect(confirmUpload(item, [{ ...doc, versionCount: 3 }], signal)).rejects.toThrow();
  expect(confirm).not.toHaveBeenCalled();
});
it("checks exact duplicate content even with a different name and honors abort", async () => {
  const hash = await computeSHA256(await item.file.arrayBuffer());
  const existing = { name: "other", latestVersion: { file_size: item.file.size, sha256_hash: hash } } as VaultDocument;
  vi.stubGlobal("confirm", () => false);
  await expect(confirmUpload(item, [existing], signal)).rejects.toThrow("cancelada");
  vi.stubGlobal("confirm", () => true);
  expect(await confirmUpload(item, [existing], signal)).toBe(item);
  await expect(confirmUpload(item, [existing], AbortSignal.abort())).rejects.toThrow();
});
it("formats dates, sizes and fingerprints without crashing on invalid inputs", () => {
  expect([NaN, -1, 8, 1024, 2 ** 20].map(formatSize)).toEqual(["—", "—", "8 B", "1.0 KB", "1.00 MB"]);
  for (const format of [formatDate, formatDateTime]) {
    expect(format("invalid")).toBe("—");
    expect(format("2026-09-18T12:00:00Z")).toContain("2026");
  }
  expect(shortHash("abc")).toBe("abc");
  expect(shortHash("1234567890a")).toBe("1234567890…");
});
it("keeps the theme usable even if local storage is inaccessible", () => {
  const classList = { add: vi.fn(), remove: vi.fn() };
  vi.stubGlobal("document", { documentElement: { classList } });
  const theme = useThemeStore.getState();
  theme.initTheme();
  theme.setTheme("light");
  expect(classList.remove).toHaveBeenCalledWith("dark");
  theme.toggleTheme();
  expect(useThemeStore.getState().theme).toBe("dark");
  expect(classList.add).toHaveBeenCalledWith("dark");
});
it("unregisters old cleanup hooks and invalidates stale operations", () => {
  const fn = vi.fn(),
    release = registerSensitiveCleanup(fn),
    previous = sensitiveGeneration();
  clearSensitiveState();
  release();
  clearSensitiveState();
  expect(fn).toHaveBeenCalledTimes(1);
  expect(sensitiveGeneration()).toBe(previous + 2);
});

it("renders the decorative brand with default and custom sizes", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { default: Logo } = await import("../src/shared/components/HexaMugenLogo");
  const svg = renderToStaticMarkup(createElement(Logo));
  expect(svg).toContain('aria-hidden="true"');
  expect(svg).toContain('class="h-9 w-9"');
  expect(renderToStaticMarkup(createElement(Logo, { className: "compact" }))).toContain('class="compact"');
});
