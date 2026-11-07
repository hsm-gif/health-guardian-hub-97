// Import of laboratory reference intervals (P4 / M4). Fictional values only:
// the platform provides no interval, the laboratory imports its own.
import { loadTs, check, done } from "./load-ts.mjs";

const rg = await loadTs("src/lib/lab/ranges-import.ts");

check(
  "sex: M, H, homme, F, femme, empty or tous for both",
  rg.parseSex("H") === "M" &&
    rg.parseSex("femme") === "F" &&
    rg.parseSex("") === null &&
    rg.parseSex("tous") === null &&
    rg.parseSex("x") === undefined,
);
check(
  "ages in years or days",
  rg.parseAgeDays("18") === Math.round(18 * 365.25) &&
    rg.parseAgeDays("15j") === 15 &&
    rg.parseAgeDays("0,5") === Math.round(0.5 * 365.25) &&
    rg.parseAgeDays("") === null &&
    rg.parseAgeDays("vieux") === undefined,
);
const r = rg.parseRanges(
  [
    "Code analyse;Sexe;Âge min;Âge max;Borne basse;Borne haute;Critique basse;Critique haute;Unité",
    "FICT;F;18;;1,0;2,0;0,5;3,0;g/L",
    "FICT;M;18;;1,2;2,2;;;g/L",
    "FICT;;0;17;0,8;1,8;;;g/L",
    "FICT;F;30;40;1;2;;;",
    "AUTRE;X;;;1;2;;;",
    "AUTRE;;;;3;1;;;",
    "AUTRE;;;;1;2;1,5;;",
    "AUTRE;;20;10;1;2;;;",
    "VIDE;;;;;;;;",
  ].join("\n"),
);
check(
  "valid bands kept with ages in days and decimal commas",
  r.rows.length === 3 &&
    r.rows[0].sex === "F" &&
    r.rows[0].age_min_days === Math.round(18 * 365.25) &&
    r.rows[0].age_max_days === null &&
    r.rows[0].critical_low === 0.5 &&
    r.rows[2].sex === null,
);
const keys = (line) =>
  r.issues
    .filter((i) => i.line === line)
    .map((i) => i.key)
    .join(",");
check(
  "overlap, sex, bounds, critical inside, age order and empty bounds reported on their lines",
  keys(5) === "imp_err_overlap" &&
    keys(6) === "imp_err_sex" &&
    keys(7) === "imp_err_bounds" &&
    keys(8) === "imp_err_critical" &&
    keys(9) === "imp_err_age_order" &&
    keys(10) === "imp_err_required",
);
const tpl = rg.parseRanges(rg.RANGES_TEMPLATE);
check("the template reads without problem", tpl.rows.length === 3 && tpl.issues.length === 0);

done();
