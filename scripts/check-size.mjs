import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const ignored = new Set([
  ".git",
  "node_modules",
  "dist",
  "dist-ssr",
  "coverage",
  "playwright-report",
  "test-results",
  ".temp",
  ".branches",
  ".cache",
]);
function* sources(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory() && !ignored.has(entry.name)) yield* sources(path);
    if (
      entry.isFile() &&
      /\.(?:[cm]?[jt]sx?|css|sql|html|sh|toml|yml|yaml)$/.test(path) &&
      entry.name !== "pnpm-lock.yaml"
    )
      yield path;
  }
}
let count = 0;
for (const file of sources(".")) {
  count++;
  const source = readFileSync(file, "utf8");
  const lines = source.split("\n").length - Number(source.endsWith("\n"));
  if (lines > 200) {
    console.error(file, lines);
    process.exitCode = 1;
  }
}
console.log("Archivos comprobados", count);
