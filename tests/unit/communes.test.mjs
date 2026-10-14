// Communes import (É4): CSV parsing, corrections, checks, and the shipped data.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { check, done, ROOT } from "./load-ts.mjs";
import {
  applyCorrections,
  checkCommunes,
  normalizeCommunes,
  parseCsv,
} from "../../scripts/communes-lib.mjs";

const rows = parseCsv(
  '﻿nom,nom_ar,code_wilaya,code_postal\r\n"Bab El Oued, centre",باب الوادي,16,16009\r\n"Ksar ""El"" Boukhari",قصر البخاري,67,\r\n',
);
check(
  "csv: BOM, CRLF, quoted commas and escaped quotes",
  rows.length === 2 &&
    rows[0].nom === "Bab El Oued, centre" &&
    rows[1].nom === 'Ksar "El" Boukhari',
);
const norm = normalizeCommunes(rows);
check(
  "csv: alternative headers mapped (official file)",
  norm[0].name === "Bab El Oued, centre" && norm[0].name_ar === "باب الوادي",
);
check(
  "csv: wilaya code padded, empty postal code -> null",
  norm[0].wilaya_code === "16" && norm[1].postal_code === null,
);
check(
  "csv: semicolon separator accepted",
  parseCsv("name_fr;name_ar;wilaya_code\nAdrar;أدرار;1\n")[0].wilaya_code === "1",
);

const sample = [
  { wilaya_code: "08", name: "Tabelbala", name_ar: "تبلبالة" },
  { wilaya_code: "08", name: "Taghit", name_ar: "تاغيت" },
];
const fix = { commune: "Tabelbala", field: "wilaya_code", from: "08", to: "52" };
check(
  "corrections: applied",
  applyCorrections(sample, [fix])[0].wilaya_code === "52" && sample[0].wilaya_code === "08",
);
let threw = false;
try {
  applyCorrections(sample, [{ ...fix, commune: "Nowhere" }]);
} catch {
  threw = true;
}
check("corrections: a fix that matches nothing stops the import", threw);

const probs = checkCommunes(
  [
    { wilaya_code: "99", name: "X", name_ar: "س" },
    { wilaya_code: "01", name: "Adrar", name_ar: "" },
    { wilaya_code: "01", name: "adrar", name_ar: "أدرار" },
  ],
  ["01", "02"],
  { "01": 1 },
);
check(
  "checks: unknown wilaya, missing name, duplicate, empty wilaya, wrong count",
  [
    "Wilaya inconnue 99",
    "Nom manquant",
    "Doublon",
    "Aucune commune pour la wilaya 02",
    "Wilaya 01",
  ].every((p) => probs.some((x) => x.includes(p))),
);

// The data shipped in data/communes/ passes every check once corrected.
const wilayaCodes = [
  ...readFileSync(
    join(ROOT, "supabase/migrations/20261013130000_wilayas_referential.sql"),
    "utf8",
  ).matchAll(/^\s+\('(\d{2})', '/gm),
].map((m) => m[1]);
const codes = [...new Set(wilayaCodes)];
const expected = Object.fromEntries(
  parseCsv(readFileSync(join(ROOT, "data/communes/geoalgeria-1.3.0-wilayas.csv"), "utf8")).map(
    (w) => [String(w.code).padStart(2, "0"), Number(w.post_reform_communes || w.communes_count)],
  ),
);
const shipped = applyCorrections(
  normalizeCommunes(
    parseCsv(readFileSync(join(ROOT, "data/communes/geoalgeria-1.3.0-communes.csv"), "utf8")),
  ),
  JSON.parse(readFileSync(join(ROOT, "data/communes/corrections.json"), "utf8")),
);
const shippedProblems = checkCommunes(shipped, codes, expected);
check(
  `data: 1541 communes over the 69 wilayas, consistent${shippedProblems.length ? ` (${shippedProblems.slice(0, 3)})` : ""}`,
  shipped.length === 1541 && codes.length === 69 && shippedProblems.length === 0,
);
const migration = readFileSync(
  join(ROOT, "supabase/migrations/20261014220000_communes.sql"),
  "utf8",
);
check(
  "data: generated migration is up to date (rerun scripts/import-communes.mjs)",
  (migration.match(/^\s+\('\d{2}', /gm) ?? []).length === shipped.length,
);

done();
