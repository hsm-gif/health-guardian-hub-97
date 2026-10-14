#!/usr/bin/env node
// Generates supabase/migrations/20261014220000_communes.sql from a communes CSV.
//
//   node scripts/import-communes.mjs [communes.csv] [--wilayas wilayas.csv]
//
// Defaults to the GeoAlgeria files in data/communes/ (see its README). The
// wilaya codes come from the wilayas migration; the file is refused if a
// commune points to an unknown wilaya, a wilaya has none, or (with --wilayas)
// the per-wilaya counts differ.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyCorrections,
  checkCommunes,
  communesMigrationSql,
  normalizeCommunes,
  parseCsv,
} from "./communes-lib.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const wIdx = args.indexOf("--wilayas");
const wilayasCsv =
  wIdx >= 0 ? args.splice(wIdx, 2)[1] : join(ROOT, "data/communes/geoalgeria-1.3.0-wilayas.csv");
const communesCsv = args[0] ?? join(ROOT, "data/communes/geoalgeria-1.3.0-communes.csv");
const OUT = join(ROOT, "supabase/migrations/20261014220000_communes.sql");

const wilayaMigration = readFileSync(
  join(ROOT, "supabase/migrations/20261013130000_wilayas_referential.sql"),
  "utf8",
);
const wilayaCodes = [
  ...new Set([...wilayaMigration.matchAll(/^\s+\('(\d{2})', '/gm)].map((m) => m[1])),
];

let expected = null;
if (wilayasCsv) {
  expected = {};
  for (const w of parseCsv(readFileSync(wilayasCsv, "utf8"))) {
    expected[String(w.code).padStart(2, "0")] = Number(w.post_reform_communes || w.communes_count);
  }
}

const corrections = JSON.parse(readFileSync(join(ROOT, "data/communes/corrections.json"), "utf8"));
const communes = applyCorrections(
  normalizeCommunes(parseCsv(readFileSync(communesCsv, "utf8"))),
  corrections,
).sort((a, b) => a.wilaya_code.localeCompare(b.wilaya_code) || a.name.localeCompare(b.name, "fr"));

const problems = checkCommunes(communes, wilayaCodes, expected);
if (problems.length) {
  console.error(
    `Fichier refusé (${problems.length} problème(s)) :\n- ${problems.slice(0, 30).join("\n- ")}`,
  );
  process.exit(1);
}

const source = `Source: ${relative(ROOT, communesCsv).replace(/\\/g, "/")}, ${corrections.length} correction(s) from data/communes/corrections.json.`;
writeFileSync(OUT, communesMigrationSql(communes, source));
console.log(`${communes.length} communes, ${wilayaCodes.length} wilayas -> ${relative(ROOT, OUT)}`);
