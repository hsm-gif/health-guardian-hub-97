// Import of the national nomenclature of medicines (docs/PLAN-PERFECTIONNEMENT.md,
// P4 / M1) into standard_medications. The official file is provided by the
// project owner (decision D5); nothing is typed by hand. Pure, unit-tested.
//
// Accepted columns (header spellings in the aliases; order free):
// registration number, DCI (required), brand name, form, strength, packaging,
// holder (laboratory), list (I, II, narcotic), ATC code, reimbursable,
// reference price, marketed.
import {
  parseBoolean,
  parseNumber,
  readTable,
  type ColumnSpec,
  type RowIssue,
} from "../import/table";

export const NOMENCLATURE_COLUMNS = {
  registration_number: {
    aliases: [
      "n_enregistrement",
      "n_d_enregistrement",
      "num_enregistrement",
      "numero_enregistrement",
      "numero_d_enregistrement",
      "enregistrement",
      "n_enr",
      "code_enregistrement",
    ],
  },
  generic_name: {
    aliases: ["dci", "denomination_commune_internationale", "denomination_commune", "molecule"],
    required: true,
  },
  brand_name: {
    aliases: ["nom_de_marque", "marque", "nom_commercial", "specialite", "denomination"],
  },
  form: { aliases: ["forme", "forme_pharmaceutique"] },
  strength: { aliases: ["dosage", "dose"] },
  packaging: { aliases: ["conditionnement", "cond", "presentation"] },
  holder: { aliases: ["laboratoire", "titulaire", "laboratoire_titulaire", "labo", "fabricant"] },
  list_class: { aliases: ["liste", "list", "classe_liste"] },
  atc_class: { aliases: ["atc", "code_atc", "classe_atc"] },
  reimbursable: { aliases: ["remboursable", "rembourse", "remb"] },
  reference_price: {
    aliases: ["tarif_de_reference", "tarif_reference", "tr", "prix_de_reference"],
  },
  marketed: { aliases: ["commercialise", "statut", "etat"] },
} satisfies ColumnSpec<string>;

export type MedicationImportRow = {
  code: string;
  registration_number: string | null;
  generic_name: string;
  brand_name: string | null;
  form: string | null;
  strength: string | null;
  packaging: string | null;
  holder: string | null;
  list_class: "I" | "II" | "stupefiant" | null;
  atc_class: string | null;
  reimbursable: boolean | null;
  reference_price: number | null;
  marketed: boolean;
  requires_prescription: boolean;
};

const orNull = (v: string) => (v === "" ? null : v);

/** ATC code, from the anatomical group (N) to the substance (N02BE01). */
export const ATC = /^[A-Z](\d{2}([A-Z]([A-Z](\d{2})?)?)?)?$/;

function listClass(v: string): MedicationImportRow["list_class"] | undefined {
  const s = v
    .toLowerCase()
    .replace(/liste|list/g, "")
    .trim();
  if (s === "") return null;
  if (["i", "1"].includes(s)) return "I";
  if (["ii", "2"].includes(s)) return "II";
  if (s.startsWith("stup")) return "stupefiant";
  return undefined;
}

function marketed(v: string): boolean | undefined {
  const b = parseBoolean(v);
  if (b !== null) return b;
  const s = v.toLowerCase();
  if (s === "") return true;
  if (/retir|suspend|arret|abrog/.test(s)) return false;
  if (/commercialis|disponible|actif/.test(s)) return true;
  return undefined;
}

/** Stable code of a line without registration number: DCI, form and strength. */
export function medicationCode(r: {
  generic_name: string;
  form: string | null;
  strength: string | null;
}) {
  const slug = [r.generic_name, r.form, r.strength]
    .filter(Boolean)
    .join("-")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `NOM-${slug}`;
}

export function parseNomenclature(text: string): {
  rows: MedicationImportRow[];
  issues: RowIssue[];
  missing: string[];
  ignored: string[];
} {
  const { records, missing, ignored } = readTable(text, NOMENCLATURE_COLUMNS);
  const rows: MedicationImportRow[] = [];
  const issues: RowIssue[] = [];
  const seen = new Map<string, number>();
  if (missing.length) return { rows, issues, missing, ignored };
  for (const { line, values: v } of records) {
    const before = issues.length;
    const problem = (key: string, value: string) => issues.push({ line, key, params: { value } });
    if (!v.generic_name) problem("imp_err_required", "DCI");
    const list = listClass(v.list_class);
    if (list === undefined) problem("imp_err_list", v.list_class);
    const price = parseNumber(v.reference_price);
    if (Number.isNaN(price)) problem("imp_err_number", v.reference_price);
    const isMarketed = marketed(v.marketed);
    if (isMarketed === undefined) problem("imp_err_status", v.marketed);
    const reimb = parseBoolean(v.reimbursable);
    if (v.reimbursable !== "" && reimb === null) problem("imp_err_boolean", v.reimbursable);
    const atc = v.atc_class.toUpperCase().replace(/\s/g, "");
    if (atc && !ATC.test(atc)) problem("imp_err_atc", v.atc_class);
    if (issues.length > before) continue;
    const base = {
      generic_name: v.generic_name,
      form: orNull(v.form),
      strength: orNull(v.strength),
    };
    const registration = orNull(v.registration_number);
    const code = registration ? `DZ-${registration}` : medicationCode(base);
    const previous = seen.get(code);
    if (previous) {
      issues.push({
        line,
        key: "imp_err_duplicate",
        params: { value: registration ?? code, line: previous },
      });
      continue;
    }
    seen.set(code, line);
    rows.push({
      code,
      registration_number: registration,
      ...base,
      brand_name: orNull(v.brand_name),
      packaging: orNull(v.packaging),
      holder: orNull(v.holder),
      list_class: list ?? null,
      atc_class: atc || null,
      reimbursable: reimb,
      reference_price: price,
      marketed: isMarketed ?? true,
      requires_prescription: list != null,
    });
  }
  return { rows, issues, missing, ignored };
}

/** Header and one example line, to fill in from the official file. */
export const NOMENCLATURE_TEMPLATE =
  "N° enregistrement;DCI;Nom de marque;Forme;Dosage;Conditionnement;Laboratoire;Liste;Code ATC;Remboursable;Tarif de référence;Commercialisé\n" +
  "EXEMPLE-0001;Exemple DCI;Exemple marque;comprimé;500 mg;boîte de 20;Laboratoire exemple;II;N02BE01;oui;120,00;oui\n";
