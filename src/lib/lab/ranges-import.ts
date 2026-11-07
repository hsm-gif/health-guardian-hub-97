// Import of reference intervals by the biologist (docs/PLAN-PERFECTIONNEMENT.md,
// P4 / M4) into lab_test_ranges: one line per test, sex and age band, with
// the reference and critical bounds the laboratory has validated. The
// platform provides no interval (assumed choice): the biologist imports the
// laboratory's own. Pure, unit-tested.
import { parseNumber, readTable, type ColumnSpec, type RowIssue } from "../import/table";

export const RANGE_COLUMNS = {
  code: { aliases: ["code_analyse", "code_test", "analyse", "test", "parametre"], required: true },
  sex: { aliases: ["sexe", "genre"] },
  age_min: { aliases: ["age_min", "age_de", "age_minimum", "de"] },
  age_max: { aliases: ["age_max", "age_a", "age_maximum", "a"] },
  ref_low: { aliases: ["borne_basse", "normale_basse", "valeur_basse", "min", "ref_min"] },
  ref_high: { aliases: ["borne_haute", "normale_haute", "valeur_haute", "max", "ref_max"] },
  critical_low: { aliases: ["critique_basse", "alerte_basse", "panique_basse", "critique_min"] },
  critical_high: { aliases: ["critique_haute", "alerte_haute", "panique_haute", "critique_max"] },
  unit: { aliases: ["unite"] },
} satisfies ColumnSpec<string>;

export type RangeImportRow = {
  code: string;
  sex: "M" | "F" | null;
  age_min_days: number | null;
  age_max_days: number | null;
  ref_low: number | null;
  ref_high: number | null;
  critical_low: number | null;
  critical_high: number | null;
  unit: string | null;
};

/** M/H/homme/male, F/femme/female; empty or "tous" for both. */
export function parseSex(v: string): "M" | "F" | null | undefined {
  const s = v.trim().toLowerCase();
  if (["", "tous", "t", "all", "les deux", "*"].includes(s)) return null;
  if (["m", "h", "homme", "masculin", "male", "ذكر"].includes(s)) return "M";
  if (["f", "femme", "feminin", "féminin", "female", "أنثى"].includes(s)) return "F";
  return undefined;
}

/** Age in years ("18", "0,5") or days ("15j", "15 d", "15 jours"); empty → open. */
export function parseAgeDays(v: string): number | null | undefined {
  const s = v.trim().toLowerCase();
  if (!s) return null;
  const m = s.match(/^(\d+(?:[.,]\d+)?)\s*(j|jours?|d|days?|a|ans?|y)?$/);
  if (!m) return undefined;
  const n = Number(m[1].replace(",", "."));
  return m[2] && /^(j|d)/.test(m[2]) ? Math.round(n) : Math.round(n * 365.25);
}

export function parseRanges(text: string): {
  rows: RangeImportRow[];
  issues: RowIssue[];
  missing: string[];
  ignored: string[];
} {
  const { records, missing, ignored } = readTable(text, RANGE_COLUMNS);
  const rows: (RangeImportRow & { line: number })[] = [];
  const issues: RowIssue[] = [];
  if (missing.length) return { rows: [], issues, missing, ignored };
  for (const { line, values: v } of records) {
    const before = issues.length;
    const bad = (key: string, value: string) => issues.push({ line, key, params: { value } });
    if (!v.code) bad("imp_err_required", "code");
    const sex = parseSex(v.sex);
    if (sex === undefined) bad("imp_err_sex", v.sex);
    const ageMin = parseAgeDays(v.age_min);
    const ageMax = parseAgeDays(v.age_max);
    if (ageMin === undefined) bad("imp_err_age", v.age_min);
    if (ageMax === undefined) bad("imp_err_age", v.age_max);
    const n = {} as Record<
      "ref_low" | "ref_high" | "critical_low" | "critical_high",
      number | null
    >;
    for (const k of ["ref_low", "ref_high", "critical_low", "critical_high"] as const) {
      const x = parseNumber(v[k]);
      if (Number.isNaN(x)) bad("imp_err_number", v[k]);
      n[k] = Number.isNaN(x) ? null : x;
    }
    if (issues.length > before) continue;
    if (ageMin != null && ageMax != null && ageMin > ageMax)
      bad("imp_err_age_order", `${v.age_min} > ${v.age_max}`);
    if (n.ref_low != null && n.ref_high != null && n.ref_low > n.ref_high)
      bad("imp_err_bounds", `${v.ref_low} > ${v.ref_high}`);
    // A critical value lies outside the reference interval.
    if (n.critical_low != null && n.ref_low != null && n.critical_low > n.ref_low)
      bad("imp_err_critical", `${v.critical_low} > ${v.ref_low}`);
    if (n.critical_high != null && n.ref_high != null && n.critical_high < n.ref_high)
      bad("imp_err_critical", `${v.critical_high} < ${v.ref_high}`);
    if (
      n.ref_low == null &&
      n.ref_high == null &&
      n.critical_low == null &&
      n.critical_high == null
    )
      bad("imp_err_required", "bornes");
    if (issues.length > before) continue;
    rows.push({
      line,
      code: v.code.trim(),
      sex: sex ?? null,
      age_min_days: ageMin ?? null,
      age_max_days: ageMax ?? null,
      ...n,
      unit: v.unit || null,
    });
  }
  // Two bands of the same test and sex must not overlap.
  const kept: RangeImportRow[] = [];
  for (const r of rows) {
    const clash = rows.find(
      (o) =>
        o !== r &&
        o.line < r.line &&
        o.code === r.code &&
        (o.sex === r.sex || o.sex === null || r.sex === null) &&
        (o.age_min_days ?? 0) <= (r.age_max_days ?? Infinity) &&
        (r.age_min_days ?? 0) <= (o.age_max_days ?? Infinity),
    );
    if (clash) {
      issues.push({
        line: r.line,
        key: "imp_err_overlap",
        params: { value: r.code, line: clash.line },
      });
      continue;
    }
    const { line: _line, ...row } = r;
    kept.push(row);
  }
  return { rows: kept, issues, missing, ignored };
}

export const RANGES_TEMPLATE =
  "Code analyse;Sexe;Âge min;Âge max;Borne basse;Borne haute;Critique basse;Critique haute;Unité\n" +
  "EXEMPLE;F;18;;1,0;2,0;0,5;3,0;g/L\n" +
  "EXEMPLE;M;18;;1,2;2,2;0,5;3,0;g/L\n" +
  "EXEMPLE;;0;17;0,8;1,8;;;g/L\n";
