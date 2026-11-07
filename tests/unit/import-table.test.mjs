// Reading of spreadsheet exports and import of the medicines nomenclature
// (P4 / M1). Fictional data only: no real medicine is described here.
import { loadTs, check, done } from "./load-ts.mjs";

const tbl = await loadTs("src/lib/import/table.ts");
const nom = await loadTs("src/lib/medications/nomenclature.ts");

// ---------- Generic reading ----------
check(
  "delimiter detected (; , tab) and quotes handled",
  JSON.stringify(tbl.parseDelimited('a;b\n"x;y";"he said ""hi"""')) ===
    JSON.stringify([
      ["a", "b"],
      ["x;y", 'he said "hi"'],
    ]) &&
    tbl.parseDelimited("a\tb\n1\t2")[1][1] === "2" &&
    tbl.parseDelimited("a,b\n1,2")[1][0] === "1",
);
check(
  "BOM, Windows line ends, blank lines and line breaks inside quotes",
  (() => {
    const rows = tbl.parseDelimited('\uFEFFa;b\r\n\r\n"l1\nl2";z\r\n');
    return rows.length === 2 && rows[1][0] === "l1\nl2" && rows[0][0] === "a";
  })(),
);
check(
  "headers compared without accents, case or punctuation",
  tbl.normalizeHeader("N° d'Enregistrement ") === "n_d_enregistrement" &&
    tbl.normalizeHeader("Dénomination Commune") === "denomination_commune",
);
check(
  "numbers with a comma, booleans in French",
  tbl.parseNumber("12,5") === 12.5 &&
    tbl.parseNumber("") === null &&
    Number.isNaN(tbl.parseNumber("abc")) &&
    tbl.parseBoolean("Oui") === true &&
    tbl.parseBoolean("non") === false &&
    tbl.parseBoolean("peut-être") === null,
);

// ---------- Nomenclature ----------
const csv = [
  "N° enregistrement;DCI;Nom de marque;Forme;Dosage;Laboratoire;Liste;Code ATC;Remboursable;Tarif de référence;Statut",
  "TEST-001;Moleculine;Fictivex;comprimé;10 mg;Labo fictif;II;A01AA01;oui;100,50;commercialisé",
  "TEST-002;Placebine;;sirop;;Labo fictif;;;non;;retiré",
  "TEST-003;Erronine;;comprimé;;;III;XX;peut-être;abc;inconnu",
  "TEST-001;Doublonine;;;;;;;;;",
  ";;;;;;;;;;",
  ";Sansnumero;;gélule;5 mg;;;;;;",
  "TEST-004;;Marqueseule;;;;;;;;",
].join("\n");
const r = nom.parseNomenclature(csv);
check("valid lines kept, others set aside", r.rows.length === 3 && r.missing.length === 0);
const first = r.rows.find((x) => x.registration_number === "TEST-001");
check(
  "fields mapped: code from the registration number, list, ATC, price, prescription",
  first.code === "DZ-TEST-001" &&
    first.generic_name === "Moleculine" &&
    first.list_class === "II" &&
    first.atc_class === "A01AA01" &&
    first.reference_price === 100.5 &&
    first.reimbursable === true &&
    first.requires_prescription === true &&
    first.marketed === true,
);
const withdrawn = r.rows.find((x) => x.registration_number === "TEST-002");
check(
  "withdrawn medicine kept as not marketed, no list: no prescription required",
  withdrawn.marketed === false &&
    withdrawn.requires_prescription === false &&
    withdrawn.reimbursable === false,
);
const noNumber = r.rows.find((x) => x.generic_name === "Sansnumero");
check(
  "line without registration number: stable code from DCI, form and strength",
  noNumber.code === "NOM-SANSNUMERO-GELULE-5-MG" && noNumber.registration_number === null,
);
const keysOf = (line) =>
  r.issues
    .filter((i) => i.line === line)
    .map((i) => i.key)
    .sort()
    .join(",");
check(
  "every problem of a line reported by key (list, ATC, number, boolean, status)",
  keysOf(4) === "imp_err_atc,imp_err_boolean,imp_err_list,imp_err_number,imp_err_status",
);
check(
  "duplicate registration number reported with its first line",
  keysOf(5) === "imp_err_duplicate",
);
check(
  "missing DCI reported on its file line, after a blank line (line 8)",
  keysOf(8) === "imp_err_required",
);
const noDci = nom.parseNomenclature("Nom de marque;Forme\nX;comprimé");
check(
  "file without a DCI column: required column reported, nothing read",
  noDci.missing.includes("generic_name") && noDci.rows.length === 0,
);
const template = nom.parseNomenclature(nom.NOMENCLATURE_TEMPLATE);
check(
  "the downloadable template reads without problem",
  template.rows.length === 1 && template.issues.length === 0,
);

done();
