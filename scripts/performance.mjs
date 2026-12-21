import { preview } from "vite";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
async function measure(index) {
  const path = "coverage/lighthouse-" + index + ".json";
  const args = [
    "exec",
    "lighthouse",
    "http://127.0.0.1:5192/",
    "--quiet",
    "--output=json",
    "--output-path=" + path,
    "--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage --disable-gpu",
  ];
  const env = { ...process.env };
  if (!env.CHROME_PATH && existsSync("/usr/bin/chromium")) env.CHROME_PATH = "/usr/bin/chromium";
  const child = spawn("pnpm", args, { env, stdio: "inherit" });
  if ((await once(child, "exit"))[0] !== 0) throw Error("Lighthouse falló");
  return JSON.parse(readFileSync(path, "utf8")).categories;
}
const server = await preview({ preview: { port: 5192, strictPort: true, host: "127.0.0.1" } });
try {
  mkdirSync("coverage", { recursive: true });
  const samples = [];
  for (let i = 1; i <= 3; i++) samples.push(await measure(i));
  const scores = {};
  for (const key of ["performance", "seo", "accessibility", "best-practices"]) {
    const values = samples.map((c) => c[key].score);
    if (!values.every(Number.isFinite)) throw Error("Medición incompleta");
    console.log(key, values);
    scores[key] = values.sort((a, b) => a - b)[1];
    if (scores[key] < 0.95) process.exitCode = 1;
  }
  console.table(scores);
  writeFileSync("coverage/scores.json", JSON.stringify(scores));
} finally {
  await server.close();
}
