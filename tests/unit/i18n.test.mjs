// Translation modules (src/i18n/*.ts): same keys and placeholders in every
// language. Arabic has no fallback, so a missing key would show its raw name.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";

const files = readdirSync(join(ROOT, "src/i18n")).filter(
  (f) => f.endsWith(".ts") && !["index.ts", "types.ts"].includes(f),
);
const placeholders = (s) =>
  [...s.matchAll(/\{(\w+)\}/g)]
    .map((m) => m[1])
    .sort()
    .join(",");

for (const f of files) {
  const mod = await loadTs(`src/i18n/${f}`);
  const dict = Object.values(mod).find((v) => v && typeof v === "object" && v.fr && v.ar);
  check(`${f}: exports a dictionary module`, Boolean(dict));
  if (!dict) continue;
  const fr = Object.keys(dict.fr);
  for (const lang of ["ar", "en"]) {
    const keys = Object.keys(dict[lang]);
    const missing = fr.filter((k) => !(k in dict[lang]));
    const extra = keys.filter((k) => !(k in dict.fr));
    check(
      `${f}: ${lang} has every key${missing.length ? ` (missing: ${missing.slice(0, 8)})` : ""}`,
      !missing.length,
    );
    check(
      `${f}: ${lang} has no unknown key${extra.length ? ` (extra: ${extra.slice(0, 8)})` : ""}`,
      !extra.length,
    );
    const badVars = fr.filter(
      (k) => k in dict[lang] && placeholders(dict.fr[k]) !== placeholders(dict[lang][k]),
    );
    check(
      `${f}: ${lang} keeps the {placeholders}${badVars.length ? ` (${badVars.slice(0, 8)})` : ""}`,
      !badVars.length,
    );
  }
  const empty = ["fr", "ar", "en"].flatMap((l) =>
    Object.entries(dict[l])
      .filter(([, v]) => !String(v).trim())
      .map(([k]) => `${l}.${k}`),
  );
  check(`${f}: no empty text${empty.length ? ` (${empty.slice(0, 8)})` : ""}`, !empty.length);
}

done();
