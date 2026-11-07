// Drug interaction check (docs/PLAN-PERFECTIONNEMENT.md, P4 / M2): rules by
// DCI or by ATC class (a prefix of the ATC code), graded on the four levels
// of the ANSM thesaurus. The rules come from a cited source imported by the
// platform admin (decision D5); this module only applies them. Pure,
// unit-tested with fictional molecules.

export type InteractionLevel = "contraindication" | "not_recommended" | "precaution" | "consider";
/** Severity stored in prescription_alerts (and of the older rules). */
export type Severity = "contraindicated" | "major" | "moderate" | "minor";

export const LEVEL_TO_SEVERITY: Record<InteractionLevel, Severity> = {
  contraindication: "contraindicated",
  not_recommended: "major",
  precaution: "moderate",
  consider: "minor",
};
const SEVERITY_RANK: Record<Severity, number> = {
  contraindicated: 0,
  major: 1,
  moderate: 2,
  minor: 3,
};

export type MedicationRef = {
  /** As written on the prescription (brand and/or DCI). */
  label: string;
  /** DCI from the reference, when the line is linked to it. */
  dci?: string | null;
  atc?: string | null;
};

export type InteractionRule = {
  drug_a: string;
  drug_b: string;
  atc_a?: string | null;
  atc_b?: string | null;
  severity: Severity;
  level?: InteractionLevel | null;
  mechanism?: string | null;
  advice?: string | null;
  source?: string | null;
};

export type InteractionAlert = {
  rule: InteractionRule;
  /** The medicines of the pair, as written. */
  a: string;
  b: string;
  severity: Severity;
  /** True when both are in the new prescription. */
  withinPrescription: boolean;
};

/** Lower case, no accents, single spaces. */
export function fold(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A DCI is found in a label as a whole word sequence ("acide x" in "acide x 500 mg"). */
function hasWords(text: string, words: string): boolean {
  if (!words) return false;
  return ` ${text} `.includes(` ${words} `);
}

/** Does a medicine fall under one side of a rule (DCI, or ATC class)? */
export function matchesSide(m: MedicationRef, drug: string, atc?: string | null): boolean {
  // A side given by its ATC class only is stored as "[ATC B01A]": no name to look for.
  const name = drug.startsWith("[ATC") ? "" : fold(drug);
  if (
    name &&
    (fold(m.dci) === name || hasWords(fold(m.dci), name) || hasWords(fold(m.label), name))
  )
    return true;
  const cls = (atc ?? "").toUpperCase().replace(/\s/g, "");
  return Boolean(cls && m.atc && m.atc.toUpperCase().startsWith(cls));
}

function pairHits(x: MedicationRef, y: MedicationRef, r: InteractionRule): boolean {
  return (
    (matchesSide(x, r.drug_a, r.atc_a) && matchesSide(y, r.drug_b, r.atc_b)) ||
    (matchesSide(x, r.drug_b, r.atc_b) && matchesSide(y, r.drug_a, r.atc_a))
  );
}

/**
 * Interactions of a new prescription: between its own lines, and with the
 * patient's current treatments. Most serious first; each rule once per pair.
 */
export function findInteractions(
  prescribed: MedicationRef[],
  current: MedicationRef[],
  rules: InteractionRule[],
): InteractionAlert[] {
  const alerts: InteractionAlert[] = [];
  const seen = new Set<string>();
  const pairs: [MedicationRef, MedicationRef, boolean][] = [];
  for (let i = 0; i < prescribed.length; i++) {
    for (let j = i + 1; j < prescribed.length; j++)
      pairs.push([prescribed[i], prescribed[j], true]);
    for (const c of current) pairs.push([prescribed[i], c, false]);
  }
  for (const [x, y, within] of pairs) {
    for (const r of rules) {
      if (!pairHits(x, y, r)) continue;
      const key = [r.drug_a, r.drug_b, ...[fold(x.label), fold(y.label)].sort()].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      const severity = r.level ? LEVEL_TO_SEVERITY[r.level] : r.severity;
      alerts.push({ rule: r, a: x.label, b: y.label, severity, withinPrescription: within });
    }
  }
  return alerts.sort((p, q) => SEVERITY_RANK[p.severity] - SEVERITY_RANK[q.severity]);
}
