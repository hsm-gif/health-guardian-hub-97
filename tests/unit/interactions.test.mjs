// Drug interaction check (P4 / M2): fictional molecules and rules only, so
// that nothing here reads as a medical statement.
import { loadTs, check, done } from "./load-ts.mjs";

const eng = await loadTs("src/lib/medications/interactions.ts");
const imp = await loadTs("src/lib/medications/interaction-import.ts");

const rules = [
  { drug_a: "Alphaxine", drug_b: "Betamol", severity: "minor", level: "contraindication" },
  { drug_a: "[ATC Z99A]", drug_b: "Gammadol", atc_a: "Z99A", severity: "moderate", level: null },
  { drug_a: "Deltazine", drug_b: "Epsilone", severity: "major" },
];

check(
  "DCI from the reference, accents and case ignored",
  eng.matchesSide({ label: "Marque X", dci: "ALPHAXINE" }, "Alphaxine") &&
    eng.matchesSide({ label: "Bétamol 500 mg" }, "Betamol"),
);
check(
  "a DCI inside a longer word does not match",
  !eng.matchesSide({ label: "Alphaxinex 10 mg" }, "Alphaxine"),
);
check(
  "an ATC class matches every medicine of the class, never a name",
  eng.matchesSide({ label: "Autre", atc: "Z99AB01" }, "[ATC Z99A]", "Z99A") &&
    !eng.matchesSide({ label: "ATC Z99A" }, "[ATC Z99A]", "Z99A"),
);

const alerts = eng.findInteractions(
  [
    { label: "Alphaxine 1 g", dci: "Alphaxine" },
    { label: "Classe Z", atc: "Z99AA02" },
  ],
  [{ label: "Bétamol 500 mg" }, { label: "Gammadol sirop" }, { label: "Sans rapport" }],
  rules,
);
check(
  "with current treatments: by DCI and by class; the level gives the severity",
  alerts.length === 2 &&
    alerts[0].severity === "contraindicated" &&
    alerts[0].a === "Alphaxine 1 g" &&
    alerts[1].severity === "moderate" &&
    alerts.every((a) => !a.withinPrescription),
);
const within = eng.findInteractions([{ label: "Deltazine" }, { label: "Epsilone" }], [], rules);
check(
  "between two lines of the same prescription, severity of an older rule kept",
  within.length === 1 && within[0].withinPrescription && within[0].severity === "major",
);
check(
  "B then A found the same as A then B, and each pair once",
  eng.findInteractions(
    [{ label: "Betamol" }],
    [{ label: "Alphaxine" }, { label: "alphaxine" }],
    rules,
  ).length === 1,
);
check(
  "nothing in common: no alert",
  eng.findInteractions([{ label: "Sans rapport" }], [{ label: "Autre" }], rules).length === 0,
);

// ---------- Thesaurus import ----------
check(
  "the four ANSM levels, as usually written",
  imp.parseLevel("Contre-indication") === "contraindication" &&
    imp.parseLevel("Association DÉCONSEILLÉE") === "not_recommended" &&
    imp.parseLevel("Précaution d'emploi") === "precaution" &&
    imp.parseLevel("A prendre en compte") === "consider" &&
    imp.parseLevel("grave") === null,
);
const parsed = imp.parseInteractions(
  [
    "DCI A;Classe ATC A;DCI B;Classe ATC B;Niveau;Mécanisme;Conduite à tenir;Source",
    "Alphaxine;;Betamol;;Contre-indication;Mécanisme fictif;Ne pas associer;Thésaurus fictif v1",
    ";Z99A;Gammadol;;Précaution d'emploi;;;",
    "Betamol;;Alphaxine;;Association déconseillée;;;",
    "Seule;;;;À prendre en compte;;;",
    "Omega;;Psi;;grave;;;",
    "Omega;ZZ;Psi;;Contre-indication;;;",
  ].join("\n"),
);
check(
  "valid lines read: class side stored as [ATC …], level and severity",
  parsed.rows.length === 2 &&
    parsed.rows[1].drug_a === "[ATC Z99A]" &&
    parsed.rows[1].atc_a === "Z99A" &&
    parsed.rows[0].severity === "contraindicated" &&
    parsed.rows[0].source === "Thésaurus fictif v1",
);
const keys = (line) =>
  parsed.issues
    .filter((i) => i.line === line)
    .map((i) => i.key)
    .join(",");
check(
  "reversed pair, missing side, unknown level and bad ATC reported on their lines",
  keys(4) === "imp_err_duplicate" &&
    keys(5) === "imp_err_required" &&
    keys(6) === "imp_err_level" &&
    keys(7) === "imp_err_atc",
);
const template = imp.parseInteractions(imp.INTERACTION_TEMPLATE);
check(
  "the template reads without problem",
  template.rows.length === 1 && template.issues.length === 0,
);

done();
