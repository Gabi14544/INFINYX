import { test as base } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
export { expect } from "@playwright/test";
export const test = base.extend({
  page: async ({ page }, runTest, testInfo) => {
    // Keep browser tests deterministic and offline-safe for HIBP k-anonymity lookups.
    await page.route("https://api.pwnedpasswords.com/**", (route) => route.fulfill({ status: 200, body: "" }));
    if (process.env.BROWSER_COVERAGE === "1") {
      let n = 0;
      await page.exposeFunction("collectNavigationCoverage", (data: unknown) => {
        if (data) {
          const dir = "navigation-" + ++n;
          mkdirSync(testInfo.outputPath(dir), { recursive: true });
          writeFileSync(testInfo.outputPath(dir, "coverage.json"), JSON.stringify(data));
        }
      });
      await page.addInitScript(() =>
        addEventListener(
          "pagehide",
          () => {
            void Reflect.get(window, "collectNavigationCoverage")(Reflect.get(window, "__coverage__"));
          },
          { once: true },
        ),
      );
    }
    await runTest(page);
    if (process.env.BROWSER_COVERAGE === "1" && !page.isClosed()) {
      const result = await page.evaluate(() => Reflect.get(window, "__coverage__"));
      if (!result) throw Error("No se detectó instrumentación de navegador.");
      writeFileSync(testInfo.outputPath("coverage.json"), JSON.stringify(result));
    }
  },
});
