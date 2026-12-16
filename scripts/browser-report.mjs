import { readFileSync, readdirSync } from "node:fs";
import coverage from "istanbul-lib-coverage";
import report from "istanbul-lib-report";
import reports from "istanbul-reports";
const map = coverage.createCoverageMap({});
for (const path of readdirSync("test-results", { recursive: true })) {
  if (path.endsWith("/coverage.json")) map.merge(JSON.parse(readFileSync("test-results/" + path, "utf8")));
}
if (!map.files().length) throw Error("Sin cobertura de navegador");
const ctx = report.createContext({ dir: "coverage/browser", coverageMap: map });
for (const kind of ["html", "json-summary", "text-summary"]) reports.create(kind).execute(ctx);
