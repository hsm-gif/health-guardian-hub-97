// File length (P5 / A2): no source file above 1,000 lines, generated files
// and data tables aside; the files above 600 lines are listed as a warning.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { check, done, ROOT } from "./load-ts.mjs";

const LIMIT = 1000;
const WARN = 600;
// Generated or data files, and one known exception to split (one component of
// 1,000 lines: docs/PLAN-PERFECTIONNEMENT.md, P5 / A2).
const EXEMPT = [
  /^src\/integrations\/supabase\/types\.ts$/,
  /^src\/routeTree\.gen\.ts$/,
  /^src\/i18n\//,
  /^src\/lib\/lab\/catalog-defaults\.ts$/,
  /^src\/routes\/_authenticated\/clinic\.manage\.tsx$/,
];

const files = [];
const walk = (d) => {
  for (const e of readdirSync(join(ROOT, d))) {
    const p = `${d}/${e}`;
    if (statSync(join(ROOT, p)).isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e)) files.push(p);
  }
};
walk("src");
const sizes = files
  .filter((f) => !EXEMPT.some((r) => r.test(f)))
  .map((f) => [f, readFileSync(join(ROOT, f), "utf8").split("\n").length]);
const tooLong = sizes.filter(([, n]) => n > LIMIT);
check(
  `no source file above ${LIMIT} lines${tooLong.length ? ` (${tooLong.map(([f, n]) => `${f}: ${n}`).join(", ")})` : ""}`,
  tooLong.length === 0,
);
const long = sizes.filter(([, n]) => n > WARN).sort((a, b) => b[1] - a[1]);
console.log(
  `  ${long.length} file(s) above ${WARN} lines, to split when touched: ${long.map(([f, n]) => `${f.replace("src/", "")} (${n})`).join(", ")}`,
);

done();
