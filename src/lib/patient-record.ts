// The patient's own medical record (demande du porteur du projet, 16 oct.
// 2026): what the patient reads in "Mon dossier", prints, and shares by link.
// One record per account, merging the records its doctors keep (one
// patients row per doctor). Columns are listed one by one: the confidential
// note of a visit, the doctor's private note on the record and the codes of
// signed prescriptions never leave the database. collectPatientRecord takes
// the database client as a parameter (tests/unit/patient-record.test.mjs).
import type { SupabaseClient } from "@supabase/supabase-js";

export const RECORD_SECTIONS = [
  "history",
  "diagnoses",
  "visits",
  "treatments",
  "vaccinations",
  "labs",
  "imaging",
  "documents",
] as const;
export type RecordSection = (typeof RECORD_SECTIONS)[number];

export type PatientRecord = {
  format: "medilink-record/1";
  generated_at: string;
  sections: RecordSection[];
  patient: {
    full_name: string;
    date_of_birth: string | null;
    gender: string | null;
    blood_type: string | null;
    allergies: string[];
    phone: string | null;
    address: string | null;
  };
  history: { date: string | null; type: string; description: string; doctor: string | null }[];
  diagnoses: {
    date: string;
    name_fr: string | null;
    name_ar: string | null;
    certainty: string;
    is_primary: boolean;
    notes: string | null;
    doctor: string | null;
  }[];
  visits: {
    date: string;
    doctor: string | null;
    specialty: string | null;
    symptoms: string | null;
    diagnosis: string | null;
    notes: string | null;
  }[];
  treatments: {
    date: string;
    medication: string;
    dosage: string | null;
    frequency: string | null;
    duration: string | null;
    notes: string | null;
    doctor: string | null;
    revoked: boolean;
    signed: boolean;
  }[];
  vaccinations: {
    date: string;
    vaccine: string;
    lot_number: string | null;
    notes: string | null;
  }[];
  labs: {
    collected_at: string;
    validated_at: string | null;
    test_type: string;
    lab: string | null;
    results: {
      analyte: string;
      value: string;
      unit: string | null;
      ref_low: number | null;
      ref_high: number | null;
      ref_text: string | null;
      flag: string | null;
    }[];
  }[];
  imaging: {
    date: string;
    modality: string | null;
    description: string | null;
    instances: number;
  }[];
  documents: { date: string; file_name: string; category: string | null }[];
};

export function isRecordSection(v: unknown): v is RecordSection {
  return typeof v === "string" && (RECORD_SECTIONS as readonly string[]).includes(v);
}

/** Sections in the canonical order, without duplicates or unknown names. */
export function normalizeSections(list: readonly unknown[]): RecordSection[] {
  return RECORD_SECTIONS.filter((s) => list.includes(s));
}

/** Allergies are free text: "pénicilline, arachide" or one per line. */
export function splitAllergies(values: (string | null | undefined)[]): string[] {
  const seen = new Map<string, string>();
  for (const v of values)
    for (const part of (v ?? "").split(/[,;\n،]+/)) {
      const a = part.trim();
      if (a && !seen.has(a.toLowerCase())) seen.set(a.toLowerCase(), a);
    }
  return [...seen.values()];
}

function byDateDesc<T>(date: (x: T) => string | null) {
  return (a: T, b: T) => (Date.parse(date(b) ?? "") || 0) - (Date.parse(date(a) ?? "") || 0);
}

const MAX_ROWS = 2000;

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : null);

export async function collectPatientRecord(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: SupabaseClient<any>,
  userId: string,
  sections: readonly RecordSection[] = RECORD_SECTIONS,
  now: Date = new Date(),
): Promise<PatientRecord | null> {
  const { data: rows } = await db
    .from("patients")
    .select(
      "id, full_name, date_of_birth, gender, blood_type, allergies, phone, address, updated_at",
    )
    .eq("user_id", userId)
    .limit(50);
  const patients = (rows ?? []) as Row[];
  if (!patients.length) return null;
  const ids = patients.map((p) => p.id as string);
  const want = (s: RecordSection) => sections.includes(s);

  // The most recently updated record gives the identity; empty fields are
  // filled from the others.
  const sorted = [...patients].sort(byDateDesc((p) => str(p.updated_at)));
  const pick = (k: string) => {
    for (const p of sorted) if (str(p[k])) return str(p[k]);
    return null;
  };

  const select = async (table: string, columns: string, column = "patient_id", values = ids) => {
    if (!values.length) return [] as Row[];
    const { data, error } = await db.from(table).select(columns).in(column, values).limit(MAX_ROWS);
    // A table missing on an older database must not block the whole record.
    return error ? [] : ((data ?? []) as unknown as Row[]);
  };

  const [history, diagnoses, visits, prescriptions, vaccinations, samples, studies, files] =
    await Promise.all([
      want("history")
        ? select("medical_history", "type, description, occurred_at, created_at, doctor_id")
        : [],
      want("diagnoses")
        ? select("diagnoses", "disease_id, certainty, is_primary, notes, created_at, doctor_id")
        : [],
      want("visits") ? select("visits", "visit_date, symptoms, diagnosis, notes, doctor_id") : [],
      want("treatments")
        ? select(
            "prescriptions",
            "created_at, medication, dosage, frequency, duration, notes, doctor_id, revoked_at, signed_at",
          )
        : [],
      want("vaccinations")
        ? select("vaccinations", "administered_on, vaccine, lot_number, notes")
        : [],
      want("labs")
        ? select("lab_samples", "id, collected_at, validated_at, test_type, clinic_id")
        : [],
      want("imaging")
        ? select("dicom_studies", "study_date, created_at, modality, description, instances_count")
        : [],
      want("documents") ? select("medical_files", "created_at, file_name, category") : [],
    ]);

  // Only validated lab results reach the patient, as on "Mes résultats".
  const validated = samples.filter((s) => str(s.validated_at));
  const [results, diseases, labs] = await Promise.all([
    select(
      "lab_results",
      "sample_id, analyte, value, unit, ref_low, ref_high, ref_text, flag, status",
      "sample_id",
      validated.map((s) => s.id as string),
    ),
    select("diseases", "id, name_fr, name_ar", "id", [
      ...new Set(diagnoses.map((d) => d.disease_id as string)),
    ]),
    select("clinics", "id, name", "id", [
      ...new Set(validated.map((s) => str(s.clinic_id)).filter((v): v is string => !!v)),
    ]),
  ]);

  const doctorIds = [
    ...new Set(
      [...history, ...diagnoses, ...visits, ...prescriptions]
        .map((r) => str(r.doctor_id))
        .filter((v): v is string => !!v),
    ),
  ];
  const doctors = await select("profiles", "id, full_name, specialty", "id", doctorIds);
  const doctor = new Map(doctors.map((d) => [d.id as string, d]));
  const doctorName = (id: unknown) => str(doctor.get(id as string)?.full_name);
  const disease = new Map(diseases.map((d) => [d.id as string, d]));
  const labName = new Map(labs.map((c) => [c.id as string, str(c.name)]));

  return {
    format: "medilink-record/1",
    generated_at: now.toISOString(),
    sections: normalizeSections(sections),
    patient: {
      full_name: pick("full_name") ?? "",
      date_of_birth: pick("date_of_birth"),
      gender: pick("gender"),
      blood_type: pick("blood_type"),
      allergies: splitAllergies(patients.map((p) => str(p.allergies))),
      phone: pick("phone"),
      address: pick("address"),
    },
    history: history
      .map((h) => ({
        date: str(h.occurred_at) ?? str(h.created_at),
        type: str(h.type) ?? "",
        description: str(h.description) ?? "",
        doctor: doctorName(h.doctor_id),
      }))
      .sort(byDateDesc((h) => h.date)),
    diagnoses: diagnoses
      .map((d) => ({
        date: str(d.created_at) ?? "",
        name_fr: str(disease.get(d.disease_id as string)?.name_fr),
        name_ar: str(disease.get(d.disease_id as string)?.name_ar),
        certainty: str(d.certainty) ?? "",
        is_primary: d.is_primary === true,
        notes: str(d.notes),
        doctor: doctorName(d.doctor_id),
      }))
      .sort(byDateDesc((d) => d.date)),
    visits: visits
      .map((v) => ({
        date: str(v.visit_date) ?? "",
        doctor: doctorName(v.doctor_id),
        specialty: str(doctor.get(v.doctor_id as string)?.specialty),
        symptoms: str(v.symptoms),
        diagnosis: str(v.diagnosis),
        notes: str(v.notes),
      }))
      .sort(byDateDesc((v) => v.date)),
    treatments: prescriptions
      .map((p) => ({
        date: str(p.created_at) ?? "",
        medication: str(p.medication) ?? "",
        dosage: str(p.dosage),
        frequency: str(p.frequency),
        duration: str(p.duration),
        notes: str(p.notes),
        doctor: doctorName(p.doctor_id),
        revoked: !!str(p.revoked_at),
        signed: !!str(p.signed_at),
      }))
      .sort(byDateDesc((p) => p.date)),
    vaccinations: vaccinations
      .map((v) => ({
        date: str(v.administered_on) ?? "",
        vaccine: str(v.vaccine) ?? "",
        lot_number: str(v.lot_number),
        notes: str(v.notes),
      }))
      .sort(byDateDesc((v) => v.date)),
    labs: validated
      .map((s) => ({
        collected_at: str(s.collected_at) ?? "",
        validated_at: str(s.validated_at),
        test_type: str(s.test_type) ?? "",
        lab: labName.get(str(s.clinic_id) ?? "") ?? null,
        results: results
          .filter((r) => r.sample_id === s.id && r.status !== "preliminary")
          .map((r) => ({
            analyte: str(r.analyte) ?? "",
            value: String(r.value ?? ""),
            unit: str(r.unit),
            ref_low: typeof r.ref_low === "number" ? r.ref_low : null,
            ref_high: typeof r.ref_high === "number" ? r.ref_high : null,
            ref_text: str(r.ref_text),
            flag: str(r.flag),
          })),
      }))
      .sort(byDateDesc((s) => s.collected_at)),
    imaging: studies
      .map((s) => ({
        date: str(s.study_date) ?? str(s.created_at) ?? "",
        modality: str(s.modality),
        description: str(s.description),
        instances: typeof s.instances_count === "number" ? s.instances_count : 0,
      }))
      .sort(byDateDesc((s) => s.date)),
    documents: files
      .map((f) => ({
        date: str(f.created_at) ?? "",
        file_name: str(f.file_name) ?? "",
        category: str(f.category),
      }))
      .sort(byDateDesc((f) => f.date)),
  };
}

/** Number of entries in a section, for the summary and the shared-link form. */
export function sectionCount(record: PatientRecord, section: RecordSection): number {
  return record[section].length;
}

// ---------- Links to share the record (migration 20261016130000) ----------

/** Longest validity of a link, in days (also enforced by the table). */
export const RECORD_LINK_MAX_DAYS = 90;
export const RECORD_LINK_DEFAULT_DAYS = 7;
/** Wrong codes before the link locks. */
export const RECORD_LINK_MAX_ATTEMPTS = 5;

export type RecordLinkState = "active" | "expired" | "revoked" | "locked";

export function recordLinkState(
  link: { expires_at: string; revoked_at: string | null; failed_attempts: number },
  now: Date = new Date(),
): RecordLinkState {
  if (link.revoked_at) return "revoked";
  if (Date.parse(link.expires_at) <= now.getTime()) return "expired";
  if (link.failed_attempts >= RECORD_LINK_MAX_ATTEMPTS) return "locked";
  return "active";
}

/** Validity requested by the patient, clamped to 1..90 days. */
export function recordLinkExpiry(days: number, now: Date = new Date()): string {
  const d = Math.min(
    RECORD_LINK_MAX_DAYS,
    Math.max(1, Math.round(days) || RECORD_LINK_DEFAULT_DAYS),
  );
  return new Date(now.getTime() + d * 86_400_000).toISOString();
}
