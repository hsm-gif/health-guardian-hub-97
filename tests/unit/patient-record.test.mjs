// The patient's record (demande du porteur du projet, 16 oct. 2026): what the
// patient reads, prints and shares. Never the confidential note of a visit,
// only validated lab results, only the account's own records.
import { loadTs, check, done } from "./load-ts.mjs";
import { fakeDb } from "./fake-db.mjs";
import { computePacks } from "../../scripts/vite-i18n-packs.mjs";

const rec = await loadTs("src/lib/patient-record.ts");
const print = await loadTs("src/lib/record-print.ts", [
  "./print-document",
  "./format",
  "./letterhead",
]);
const packs = await computePacks();

const db = fakeDb({
  patients: [
    {
      id: "p1",
      user_id: "u1",
      full_name: "Amina Benali",
      allergies: "Pénicilline, arachide",
      blood_type: null,
      updated_at: "2026-01-01",
    },
    {
      id: "p2",
      user_id: "u1",
      full_name: "Amina BENALI",
      allergies: "pénicilline\nLatex",
      blood_type: "A+",
      date_of_birth: "1985-04-12",
      updated_at: "2026-06-01",
    },
    { id: "p3", user_id: "u2", full_name: "Autre patient", allergies: "Aspirine" },
  ],
  profiles: [{ id: "d1", full_name: "Dr Haddad", specialty: "Cardiologie" }],
  visits: [
    {
      id: "v1",
      patient_id: "p1",
      doctor_id: "d1",
      visit_date: "2026-03-01",
      diagnosis: "HTA",
      symptoms: "Céphalées",
      notes: "Revoir dans 1 mois",
      confidential_note: "SECRET-NOTE",
    },
    { id: "v2", patient_id: "p3", doctor_id: "d1", visit_date: "2026-03-02", diagnosis: "Autre" },
  ],
  prescriptions: [
    {
      id: "rx1",
      patient_id: "p2",
      doctor_id: "d1",
      created_at: "2026-03-01T10:00:00Z",
      medication: "Amlodipine",
      dosage: "5 mg",
      qr_token: "QR-SECRET",
      revoked_at: null,
      signed_at: "2026-03-01T10:00:00Z",
    },
    {
      id: "rx2",
      patient_id: "p1",
      doctor_id: "d1",
      created_at: "2026-04-01T10:00:00Z",
      medication: "Ancien",
      revoked_at: "2026-04-02T00:00:00Z",
    },
  ],
  lab_samples: [
    {
      id: "s1",
      patient_id: "p1",
      collected_at: "2026-02-01",
      validated_at: "2026-02-02",
      test_type: "Biochimie",
      clinic_id: "lab1",
    },
    {
      id: "s2",
      patient_id: "p1",
      collected_at: "2026-02-10",
      validated_at: null,
      test_type: "En cours",
    },
  ],
  lab_results: [
    {
      sample_id: "s1",
      analyte: "Glucose",
      value: "1.30",
      unit: "g/L",
      ref_low: 0.7,
      ref_high: 1.1,
      flag: "H",
      status: "final",
    },
    { sample_id: "s1", analyte: "Brouillon", value: "?", status: "preliminary" },
    { sample_id: "s2", analyte: "Non validé", value: "?", status: "final" },
  ],
  clinics: [{ id: "lab1", name: "Labo Central" }],
  vaccinations: [
    { patient_id: "p2", administered_on: "2025-10-01", vaccine: "Grippe", lot_number: "L-42" },
  ],
  medical_history: [
    {
      patient_id: "p1",
      type: "chronic",
      description: "Hypertension",
      occurred_at: "2020-01-01",
      doctor_id: "d1",
    },
  ],
});

// Columns requested per table: the confidential note must never be asked for.
const asked = {};
const from = db.from.bind(db);
db.from = (name) => {
  const q = from(name);
  const select = q.select;
  q.select = (cols) => ((asked[name] = [...(asked[name] ?? []), cols ?? "*"]), select(cols));
  return q;
};

const r = await rec.collectPatientRecord(
  db,
  "u1",
  rec.RECORD_SECTIONS,
  new Date("2026-10-16T08:00:00Z"),
);
check(
  "record: identity from the most recent record, gaps filled",
  r.patient.full_name === "Amina BENALI" &&
    r.patient.blood_type === "A+" &&
    r.patient.date_of_birth === "1985-04-12",
);
check(
  "record: allergies merged without duplicates",
  r.patient.allergies.join("|") === "Pénicilline|arachide|Latex",
);
check(
  "record: only the account's own records",
  r.visits.length === 1 &&
    !JSON.stringify(r).includes("Autre patient") &&
    !JSON.stringify(r).includes("Aspirine"),
);
check(
  "record: confidential note never requested nor returned",
  !Object.values(asked)
    .flat()
    .some((c) => /confidential_note|\*/.test(c)) && !JSON.stringify(r).includes("SECRET-NOTE"),
);
check("record: prescription codes never returned", !JSON.stringify(r).includes("QR-SECRET"));
check(
  "record: doctor named",
  r.visits[0].doctor === "Dr Haddad" && r.visits[0].specialty === "Cardiologie",
);
check(
  "record: treatments most recent first, cancelled flagged",
  r.treatments[0].medication === "Ancien" && r.treatments[0].revoked && !r.treatments[1].revoked,
);
check(
  "record: only validated lab samples, without preliminary results",
  r.labs.length === 1 &&
    r.labs[0].lab === "Labo Central" &&
    r.labs[0].results.map((x) => x.analyte).join() === "Glucose",
);

const part = await rec.collectPatientRecord(db, "u1", ["vaccinations"]);
check(
  "record: a shared link carries only its sections",
  part.sections.join() === "vaccinations" &&
    part.visits.length === 0 &&
    part.vaccinations.length === 1,
);
check(
  "record: no record for an account without patient file",
  (await rec.collectPatientRecord(db, "u9")) === null,
);
check(
  "sections: canonical order, unknown dropped",
  rec.normalizeSections(["labs", "x", "history", "labs"]).join() === "history,labs",
);

// Links
const now = new Date("2026-10-16T00:00:00Z");
const link = (o) => ({
  expires_at: "2026-10-20T00:00:00Z",
  revoked_at: null,
  failed_attempts: 0,
  ...o,
});
check("link: active", rec.recordLinkState(link({}), now) === "active");
check(
  "link: revoked wins",
  rec.recordLinkState(link({ revoked_at: "2026-10-15", failed_attempts: 9 }), now) === "revoked",
);
check(
  "link: expired",
  rec.recordLinkState(link({ expires_at: "2026-10-15T00:00:00Z" }), now) === "expired",
);
check(
  "link: locked after 5 wrong codes",
  rec.recordLinkState(link({ failed_attempts: 5 }), now) === "locked" &&
    rec.recordLinkState(link({ failed_attempts: 4 }), now) === "active",
);
check(
  "link: validity clamped to 1..90 days",
  rec.recordLinkExpiry(365, now) === "2027-01-14T00:00:00.000Z" &&
    rec.recordLinkExpiry(-3, now) === "2026-10-17T00:00:00.000Z",
);

// Printed record
const t = (lang) => (k) => packs[lang][k] ?? k;
const ar = print.recordHtml(r, t("ar"), "ar");
const fr = print.recordHtml(
  { ...r, patient: { ...r.patient, full_name: "<img src=x onerror=alert(1)>" } },
  t("fr"),
  "fr",
);
check(
  "print: Arabic document right to left",
  ar.includes('dir="rtl"') && ar.includes(packs.ar.rec_title),
);
check(
  "print: one numbered section per part, with contents",
  fr.includes(`8. ${packs.fr.rec_sec_documents}`) && fr.includes(packs.fr.rec_contents),
);
check("print: patient data escaped", !fr.includes("<img src=x") && fr.includes("&lt;img"));
check("print: abnormal result highlighted", fr.includes('class="ltr abn"'));
check(
  "print: allergies on the first page",
  fr.indexOf(packs.fr.rec_allergies) < fr.indexOf(packs.fr.rec_contents),
);
const keys = [
  ...new Set(
    [
      ...(await import("node:fs"))
        .readFileSync(new URL("../../src/lib/record-print.ts", import.meta.url), "utf8")
        .matchAll(/"(rec_[a-z_]+)"/g),
    ].map((m) => m[1]),
  ),
];
check(
  "print: every label translated in fr, ar, en",
  keys.length > 20 && ["fr", "ar", "en"].every((l) => keys.every((k) => packs[l][k])),
);

done();
