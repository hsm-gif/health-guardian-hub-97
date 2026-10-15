// Translation modules (src/i18n/*.ts): same keys and placeholders in every
// language. Arabic has no fallback, so a missing key would show its raw name.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadTs, check, done, ROOT } from "./load-ts.mjs";

const files = readdirSync(join(ROOT, "src/i18n")).filter(
  (f) => f.endsWith(".ts") && !f.endsWith(".d.ts") && !["index.ts", "types.ts"].includes(f),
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

// Every t("key") used in the code exists in French and Arabic: a missing key
// is shown to users as its raw name.
const known = { fr: new Set(), ar: new Set() };
const LANG_OF = {
  fr: "fr",
  landingFr: "fr",
  shellFr: "fr",
  cloudWhiteFr: "fr",
  ar: "ar",
  landingAr: "ar",
  shellAr: "ar",
  cloudWhiteAr: "ar",
};
const base = readFileSync(join(ROOT, "src/i18n/core/base.ts"), "utf8");
for (const m of base.matchAll(/const (\w+): Dict = \{([\s\S]*?)\n\};/g)) {
  const lang = LANG_OF[m[1]];
  if (lang) for (const k of m[2].matchAll(/^\s+(\w+):/gm)) known[lang].add(k[1]);
}
for (const f of files) {
  const mod = await loadTs(`src/i18n/${f}`);
  const dict = Object.values(mod).find((v) => v && typeof v === "object" && v.fr && v.ar);
  if (dict)
    for (const lang of ["fr", "ar"]) Object.keys(dict[lang]).forEach((k) => known[lang].add(k));
}
const used = new Map();
const walk = (dir) => {
  for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(rel);
    else if (/\.tsx?$/.test(e.name) && !rel.startsWith("src/i18n/") && rel !== "src/lib/i18n.tsx") {
      for (const m of readFileSync(join(ROOT, rel), "utf8").matchAll(
        /\bt\(\s*["']([a-zA-Z0-9_]+)["']/g,
      )) {
        if (!used.has(m[1])) used.set(m[1], rel);
      }
    }
  }
};
walk("src");
const unknown = [...used]
  .filter(([k]) => !known.fr.has(k) || !known.ar.has(k))
  .map(([k, f]) => `${k} (${f})`);
check(
  `every t("key") of the code is translated${unknown.length ? ` (missing: ${unknown.slice(0, 8)})` : ""}`,
  !unknown.length,
);

done();
