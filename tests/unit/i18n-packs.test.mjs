// Language packs (É10): each language ships alone, and every key resolves
// exactly as before the split (English and Tamazight fall back to French,
// Arabic has no fallback).
import { check, done } from "./load-ts.mjs";
import { computeDicts, computePacks } from "../../scripts/vite-i18n-packs.mjs";

const [packs, raw] = await Promise.all([computePacks(), computeDicts()]);
check(
  "four packs",
  ["ar", "fr", "en", "ber"].every((l) => Object.keys(packs[l]).length > 500),
);
check("French pack", packs.fr.design_title === "Identité visuelle");
check("English pack", packs.en.design_title === "Visual identity");
check("Arabic pack", packs.ar.design_title === "الهوية البصرية");
check("Tamazight keeps its own text", packs.ber.offline_banner.startsWith("Ulac tuqqna"));

// The former resolveKey() of src/lib/i18n.tsx, on the merged dictionaries.
const legacy = (lang, key) => {
  const primary = raw[lang]?.[key];
  if (primary) return primary;
  if (lang === "en" || lang === "ber") return raw.fr[key] ?? key;
  return key;
};
const allKeys = new Set(Object.values(raw).flatMap((d) => Object.keys(d)));
for (const lang of ["ar", "fr", "en", "ber"]) {
  const diff = [...allKeys].filter((k) => (packs[lang][k] ?? k) !== legacy(lang, k));
  check(
    `${lang}: ${allKeys.size} clés résolues comme avant${diff.length ? ` (écarts : ${diff.slice(0, 5)})` : ""}`,
    diff.length === 0,
  );
}
check(
  "the Arabic pack holds no French fallback",
  Object.keys(packs.ar).every((k) => raw.ar[k]),
);

done();
