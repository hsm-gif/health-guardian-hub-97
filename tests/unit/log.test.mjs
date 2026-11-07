// Structured log without personal data (P5 / Q6, src/lib/log.ts).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";

const { logLine } = await loadTs("src/lib/log.ts");

const line = JSON.parse(
  logLine(
    "warn",
    "sms_failed",
    { phone_hint: "0661 22 33 44", count: 2, skip: undefined },
    new Error("refus pour amina@example.com"),
  ),
);
check(
  "one JSON line: level, event, time, fields, cleaned error",
  line.level === "warn" &&
    line.event === "sms_failed" &&
    typeof line.at === "string" &&
    line.count === 2 &&
    !("skip" in line) &&
    !line.phone_hint.includes("0661") &&
    line.error === "Error: refus pour [email]",
);

// Server code logs through src/lib/log.ts, never console.* directly.
const files = [];
const walk = (d) => {
  for (const e of readdirSync(join(ROOT, d))) {
    const p = `${d}/${e}`;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e)) files.push(p);
  }
};
for (const d of ["src/lib", "src/routes/api", "src/modules"]) walk(d);
const allowed = new Set(["src/lib/log.ts"]);
const direct = files.filter(
  (f) =>
    !allowed.has(f) &&
    /\bconsole\.(log|warn|error|info|debug)\(/.test(readFileSync(join(ROOT, f), "utf8")),
);
check(
  `no console.* in server code${direct.length ? ` (${direct.join(", ")})` : ""}`,
  direct.length === 0,
);

done();
