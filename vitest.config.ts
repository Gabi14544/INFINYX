import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "src/**/__tests__/*.test.ts"],
    testTimeout: 30000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", "supabase/functions/**/*.ts"],
      exclude: ["**/__tests__/**", "**/*.d.ts"],
      reporter: ["text-summary", "html", "json-summary", "lcov"],
      thresholds: {
        "src/core/crypto/*.ts": { functions: 100, lines: 95, branches: 90 },
        "supabase/functions/vault-access/*.ts": { functions: 100, lines: 95, branches: 85 },
        "src/features/library/model.ts": { functions: 100, lines: 100, branches: 90 },
      },
    },
  },
});
