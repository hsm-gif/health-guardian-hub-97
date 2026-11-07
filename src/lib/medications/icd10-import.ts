// Import of the ICD-10 (docs/PLAN-PERFECTIONNEMENT.md, P4 / M3) into
// medical_codes (system icd10), used by the coding of each consultation.
// The classification itself (WHO version, French and Arabic labels, licence)
// is decision D5. Pure, unit-tested.
import { readTable, type ColumnSpec, type RowIssue } from "../import/table";

export const ICD10_COLUMNS = {
  code: {
    aliases: ["code_cim", "code_cim_10", "cim10", "cim_10", "icd10", "code_icd"],
    required: true,
  },
  label_fr: {
    aliases: ["libelle", "libelle_fr", "libelle_francais", "intitule", "designation"],
    required: true,
  },
  label_ar: { aliases: ["libelle_ar", "libelle_arabe", "arabe", "intitule_ar"] },
  chapter: { aliases: ["chapitre", "chap"] },
  parent_code: { aliases: ["parent", "code_parent", "categorie"] },
} satisfies ColumnSpec<string>;

/** A00, A00.0, A00.01 (category, subcategory, extension). */
export const ICD10_CODE = /^[A-Z]\d{2}(\.\d{1,2})?$/;

export type Icd10ImportRow = {
  system: "icd10";
  code: string;
  label_fr: string;
  label_ar: string | null;
  chapter: string | null;
  parent_code: string | null;
};

/** "a00.0" → "A00.0"; "A000" → "A00.0" (exports without the dot). */
export function normalizeIcd10(v: string): string {
  const s = v.toUpperCase().replace(/[\s†*]/g, "");
  return /^[A-Z]\d{3,4}$/.test(s) ? `${s.slice(0, 3)}.${s.slice(3)}` : s;
}

export function parseIcd10(text: string): {
  rows: Icd10ImportRow[];
  issues: RowIssue[];
  missing: string[];
  ignored: string[];
} {
  const { records, missing, ignored } = readTable(text, ICD10_COLUMNS);
  const rows: Icd10ImportRow[] = [];
  const issues: RowIssue[] = [];
  const seen = new Map<string, number>();
  if (missing.length) return { rows, issues, missing, ignored };
  for (const { line, values: v } of records) {
    const code = normalizeIcd10(v.code);
    if (!ICD10_CODE.test(code)) {
      issues.push({ line, key: "imp_err_icd10", params: { value: v.code } });
      continue;
    }
    if (!v.label_fr) {
      issues.push({ line, key: "imp_err_required", params: { value: "Libellé" } });
      continue;
    }
    const previous = seen.get(code);
    if (previous) {
      issues.push({ line, key: "imp_err_duplicate", params: { value: code, line: previous } });
      continue;
    }
    seen.set(code, line);
    const parent = v.parent_code
      ? normalizeIcd10(v.parent_code)
      : code.includes(".")
        ? code.split(".")[0]
        : null;
    rows.push({
      system: "icd10",
      code,
      label_fr: v.label_fr,
      label_ar: v.label_ar || null,
      chapter: v.chapter || null,
      parent_code: parent,
    });
  }
  return { rows, issues, missing, ignored };
}

export const ICD10_TEMPLATE =
  "Code;Libellé;Libellé arabe;Chapitre;Code parent\n" + "Z00.0;Exemple de libellé;مثال;XXI;Z00\n";
