// Import of the ICD-10 into medical_codes (P4 / M3). Fictional labels only.
import { loadTs, check, done } from "./load-ts.mjs";

const icd = await loadTs("src/lib/medications/icd10-import.ts");

check(
  "codes normalised: case, missing dot, dagger and asterisk",
  icd.normalizeIcd10("a00.0") === "A00.0" &&
    icd.normalizeIcd10("A000") === "A00.0" &&
    icd.normalizeIcd10("B01†") === "B01" &&
    icd.normalizeIcd10("Z0001") === "Z00.01",
);
const r = icd.parseIcd10(
  [
    "Code;Libellé;Libellé arabe;Chapitre",
    "Z00;Libellé fictif de catégorie;تسمية;XXI",
    "z000;Libellé fictif de sous-catégorie;;XXI",
    "A00-B99;Plage de chapitre;;I",
    "Z01;;;XXI",
    "Z00;Doublon;;XXI",
  ].join("\n"),
);
check("valid codes kept", r.rows.length === 2 && r.rows.every((x) => x.system === "icd10"));
check(
  "parent derived from the code when the column is absent",
  r.rows[0].parent_code === null && r.rows[1].code === "Z00.0" && r.rows[1].parent_code === "Z00",
);
const keys = (line) =>
  r.issues
    .filter((i) => i.line === line)
    .map((i) => i.key)
    .join(",");
check(
  "range, missing label and duplicate reported on their lines",
  keys(4) === "imp_err_icd10" && keys(5) === "imp_err_required" && keys(6) === "imp_err_duplicate",
);
check(
  "the template reads without problem",
  icd.parseIcd10(icd.ICD10_TEMPLATE).rows.length === 1 &&
    icd.parseIcd10(icd.ICD10_TEMPLATE).issues.length === 0,
);

done();
