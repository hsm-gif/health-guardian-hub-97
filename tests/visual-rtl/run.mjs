import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

function step(script) {
  const r = spawnSync(process.execPath, [join(__dirname, script)], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

step("capture.mjs");
step("assert-no-french.mjs");
step("compare.mjs");

