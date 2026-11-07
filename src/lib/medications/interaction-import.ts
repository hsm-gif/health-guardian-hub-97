// Import of an interaction thesaurus (docs/PLAN-PERFECTIONNEMENT.md, P4 / M2)
// into drug_interaction_rules: one line per pair, each side a DCI and/or an
// ATC class, the level of the ANSM thesaurus, the mechanism, what to do and
// the source. The thesaurus itself (source and licence) is decision D5.
// Pure, unit-tested.
import { readTable, type ColumnSpec, type RowIssue } from "../import/table";
import { ATC } from "./nomenclature";
import { LEVEL_TO_SEVERITY, fold, type InteractionLevel, type Severity } from "./interactions";

export const INTERACTION_COLUMNS = {
  dci_a: { aliases: ["substance_a", "molecule_a", "medicament_a", "principe_actif_a", "dci_1"] },
  atc_a: { aliases: ["classe_a", "classe_atc_a", "atc_1"] },
  dci_b: { aliases: ["substance_b", "molecule_b", "medicament_b", "principe_actif_b", "dci_2"] },
  atc_b: { aliases: ["classe_b", "classe_atc_b", "atc_2"] },
  level: { aliases: ["niveau", "niveau_de_contrainte", "contrainte"], required: true },
  mechanism: { aliases: ["mecanisme", "nature_du_risque", "risque"] },
  advice: { aliases: ["conduite_a_tenir", "cat", "conseil", "recommandation"] },
  source: { aliases: ["reference", "ref"] },
} satisfies ColumnSpec<string>;

export type InteractionImportRow = {
  drug_a: string;
  drug_b: string;
  atc_a: string | null;
  atc_b: string | null;
  level: InteractionLevel;
  severity: Severity;
  mechanism: string | null;
  advice: string | null;
  source: string | null;
};

/** The four levels of the ANSM thesaurus, as they are usually written. */
export function parseLevel(v: string): InteractionLevel | null {
  const s = fold(v);
  if (/contre indication|^ci$/.test(s)) return "contraindication";
  if (/deconseill|^ad$/.test(s)) return "not_recommended";
  if (/precaution|^pe$/.test(s)) return "precaution";
  if (/prendre en compte|^apec$|^apc$/.test(s)) return "consider";
  return null;
}

/** Label of a side kept in drug_a / drug_b: the DCI, or the ATC class. */
const sideName = (dci: string, atc: string) => dci || `[ATC ${atc}]`;

export function parseInteractions(text: string): {
  rows: InteractionImportRow[];
  issues: RowIssue[];
  missing: string[];
  ignored: string[];
} {
  const { records, missing, ignored } = readTable(text, INTERACTION_COLUMNS);
  const rows: InteractionImportRow[] = [];
  const issues: RowIssue[] = [];
  const seen = new Map<string, number>();
  if (missing.length) return { rows, issues, missing, ignored };
  for (const { line, values: v } of records) {
    const before = issues.length;
    const atcA = v.atc_a.toUpperCase().replace(/\s/g, "");
    const atcB = v.atc_b.toUpperCase().replace(/\s/g, "");
    if (!v.dci_a && !atcA) issues.push({ line, key: "imp_err_required", params: { value: "A" } });
    if (!v.dci_b && !atcB) issues.push({ line, key: "imp_err_required", params: { value: "B" } });
    if (atcA && !ATC.test(atcA))
      issues.push({ line, key: "imp_err_atc", params: { value: v.atc_a } });
    if (atcB && !ATC.test(atcB))
      issues.push({ line, key: "imp_err_atc", params: { value: v.atc_b } });
    const level = parseLevel(v.level);
    if (!level) issues.push({ line, key: "imp_err_level", params: { value: v.level } });
    if (issues.length > before || !level) continue;
    const a = sideName(v.dci_a, atcA);
    const b = sideName(v.dci_b, atcB);
    // A-B and B-A are the same pair.
    const key = [fold(a), fold(b)].sort().join("|");
    const previous = seen.get(key);
    if (previous) {
      issues.push({
        line,
        key: "imp_err_duplicate",
        params: { value: `${a} / ${b}`, line: previous },
      });
      continue;
    }
    seen.set(key, line);
    rows.push({
      drug_a: a,
      drug_b: b,
      atc_a: atcA || null,
      atc_b: atcB || null,
      level,
      severity: LEVEL_TO_SEVERITY[level],
      mechanism: v.mechanism || null,
      advice: v.advice || null,
      source: v.source || null,
    });
  }
  return { rows, issues, missing, ignored };
}

export const INTERACTION_TEMPLATE =
  "DCI A;Classe ATC A;DCI B;Classe ATC B;Niveau;Mécanisme;Conduite à tenir;Source\n" +
  "Exemple A;;;B01A;Précaution d'emploi;Exemple de mécanisme;Exemple de conduite à tenir;Thésaurus, version, page\n";
