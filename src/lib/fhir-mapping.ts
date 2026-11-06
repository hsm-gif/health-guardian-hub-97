// FHIR R4 mapping helpers — pure functions, no IO.
// Reference: https://www.hl7.org/fhir/R4/

type PatientRow = {
  id: string;
  full_name: string;
  date_of_birth: string | null;
  gender: string | null;
  phone: string | null;
  address: string | null;
  blood_type: string | null;
  allergies: string | null;
};

type VisitRow = {
  id: string;
  patient_id: string;
  doctor_id: string;
  visit_date: string;
  diagnosis: string | null;
  symptoms: string | null;
  notes: string | null;
};

type PrescriptionRow = {
  id: string;
  patient_id: string;
  doctor_id: string;
  medication: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  notes: string | null;
  signed_at: string | null;
  created_at: string;
};

export function patientToFhir(p: PatientRow) {
  const parts = (p.full_name ?? "").trim().split(/\s+/);
  const family = parts.length > 1 ? parts[parts.length - 1] : "";
  const given = parts.length > 1 ? parts.slice(0, -1) : parts;

  return {
    resourceType: "Patient",
    id: p.id,
    name: [{ use: "official", family, given }],
    gender:
      p.gender === "M" || p.gender === "male"
        ? "male"
        : p.gender === "F" || p.gender === "female"
          ? "female"
          : "unknown",
    birthDate: p.date_of_birth ?? undefined,
    telecom: p.phone ? [{ system: "phone", value: p.phone, use: "mobile" }] : undefined,
    address: p.address ? [{ text: p.address }] : undefined,
    extension: [
      p.blood_type && {
        url: "http://hl7.org/fhir/StructureDefinition/patient-bloodType",
        valueString: p.blood_type,
      },
      p.allergies && {
        url: "http://hl7.org/fhir/StructureDefinition/patient-allergies",
        valueString: p.allergies,
      },
    ].filter(Boolean),
  };
}

export function visitToEncounter(v: VisitRow) {
  return {
    resourceType: "Encounter",
    id: v.id,
    status: "finished",
    class: {
      system: "http://terminology.hl7.org/CodeSystem/v3-ActCode",
      code: "AMB",
      display: "ambulatory",
    },
    subject: { reference: `Patient/${v.patient_id}` },
    period: { start: v.visit_date },
    reasonCode: v.symptoms ? [{ text: v.symptoms }] : undefined,
    diagnosis: v.diagnosis ? [{ condition: { display: v.diagnosis } }] : undefined,
    note: v.notes ? [{ text: v.notes }] : undefined,
  };
}

export function prescriptionToMedicationRequest(rx: PrescriptionRow) {
  return {
    resourceType: "MedicationRequest",
    id: rx.id,
    status: rx.signed_at ? "active" : "draft",
    intent: "order",
    medicationCodeableConcept: { text: rx.medication },
    subject: { reference: `Patient/${rx.patient_id}` },
    authoredOn: rx.signed_at ?? rx.created_at,
    requester: { reference: `Practitioner/${rx.doctor_id}` },
    dosageInstruction: [
      {
        text: [rx.dosage, rx.frequency, rx.duration].filter(Boolean).join(" — "),
      },
    ],
    note: rx.notes ? [{ text: rx.notes }] : undefined,
  };
}

type VisitCodeRow = {
  id: string;
  visit_id: string;
  code_system: "icd10" | "ccam";
  code: string;
  label: string | null;
  kind: "diagnosis_primary" | "diagnosis_secondary" | "procedure";
};

const SYSTEM_URLS = {
  icd10: "http://hl7.org/fhir/sid/icd-10",
  ccam: "https://www.ameli.fr/ccam",
} as const;

export function visitCodeToCondition(c: VisitCodeRow, patientId: string) {
  return {
    resourceType: "Condition",
    id: c.id,
    subject: { reference: `Patient/${patientId}` },
    encounter: { reference: `Encounter/${c.visit_id}` },
    code: {
      coding: [{ system: SYSTEM_URLS[c.code_system], code: c.code, display: c.label ?? undefined }],
      text: c.label ?? c.code,
    },
    category: [
      {
        coding: [
          { code: c.kind === "diagnosis_primary" ? "problem-list-item" : "encounter-diagnosis" },
        ],
      },
    ],
  };
}

export function visitCodeToProcedure(c: VisitCodeRow, patientId: string) {
  return {
    resourceType: "Procedure",
    id: c.id,
    status: "completed",
    subject: { reference: `Patient/${patientId}` },
    encounter: { reference: `Encounter/${c.visit_id}` },
    code: {
      coding: [{ system: SYSTEM_URLS[c.code_system], code: c.code, display: c.label ?? undefined }],
      text: c.label ?? c.code,
    },
  };
}

export function buildPatientBundle(args: {
  patient: PatientRow;
  visits: VisitRow[];
  prescriptions: PrescriptionRow[];
  visitCodes?: VisitCodeRow[];
}) {
  const codes = args.visitCodes ?? [];
  const entries = [
    { resource: patientToFhir(args.patient) },
    ...args.visits.map((v) => ({ resource: visitToEncounter(v) })),
    ...args.prescriptions.map((r) => ({
      resource: prescriptionToMedicationRequest(r),
    })),
    ...codes
      .filter((c) => c.kind !== "procedure")
      .map((c) => ({ resource: visitCodeToCondition(c, args.patient.id) })),
    ...codes
      .filter((c) => c.kind === "procedure")
      .map((c) => ({ resource: visitCodeToProcedure(c, args.patient.id) })),
  ];
  return {
    resourceType: "Bundle",
    type: "collection",
    timestamp: new Date().toISOString(),
    entry: entries,
  };
}

// ---- HL7 v2 minimal parser (pipe-delimited) ----
// Parses ADT^A01 (patient register) and ORU^R01 (lab result) messages.
export type Hl7Message = {
  messageType: string;
  segments: Record<string, string[][]>;
};

export function parseHl7(raw: string): Hl7Message {
  const lines = raw.replace(/\r\n/g, "\r").replace(/\n/g, "\r").split("\r").filter(Boolean);
  const segments: Record<string, string[][]> = {};
  let messageType = "";
  for (const line of lines) {
    const fields = line.split("|");
    const seg = fields[0];
    if (seg === "MSH") {
      messageType = (fields[8] ?? "").replace("^", "^");
    }
    if (!segments[seg]) segments[seg] = [];
    segments[seg].push(fields);
  }
  return { messageType, segments };
}

export function hl7AdtToPatient(msg: Hl7Message): {
  full_name: string;
  date_of_birth: string | null;
  gender: string | null;
  phone: string | null;
} | null {
  const pid = msg.segments["PID"]?.[0];
  if (!pid) return null;
  const nameField = pid[5] ?? "";
  const [family, given] = nameField.split("^");
  const dob = pid[7] ?? "";
  const gender = pid[8] ?? "";
  const phone = pid[13] ?? "";
  return {
    full_name: [given, family].filter(Boolean).join(" ").trim() || "Inconnu",
    date_of_birth: dob ? `${dob.slice(0, 4)}-${dob.slice(4, 6)}-${dob.slice(6, 8)}` : null,
    gender: gender === "M" ? "M" : gender === "F" ? "F" : null,
    phone: phone || null,
  };
}

export function hl7OruToObservations(msg: Hl7Message): Array<{
  code: string;
  name: string;
  value: string;
  unit: string;
  observed_at: string | null;
}> {
  const obx = msg.segments["OBX"] ?? [];
  return obx.map((f) => ({
    code: (f[3] ?? "").split("^")[0] ?? "",
    name: (f[3] ?? "").split("^")[1] ?? "",
    value: f[5] ?? "",
    unit: f[6] ?? "",
    observed_at: f[14] ? `${f[14].slice(0, 4)}-${f[14].slice(4, 6)}-${f[14].slice(6, 8)}` : null,
  }));
}

// Extracts the sample/accession code from an ORU^R01 message.
// OBR-3 (filler order number) or, fallback, the sequence number itself.
export function hl7OruSampleCode(msg: Hl7Message): string | null {
  const obr = msg.segments["OBR"]?.[0];
  if (!obr) return null;
  const filler = (obr[3] ?? "").split("^")[0];
  const placer = (obr[2] ?? "").split("^")[0];
  return filler || placer || null;
}

// Map OBX segments to lab_results rows (richer than hl7OruToObservations).
export function hl7OruToLabResults(msg: Hl7Message): Array<{
  loinc_code: string | null;
  analyte: string;
  value: string;
  unit: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  flag: string | null;
  observed_at: string | null;
}> {
  const obx = msg.segments["OBX"] ?? [];
  return obx.map((f) => {
    const id = (f[3] ?? "").split("^");
    const refRaw = f[7] ?? "";
    const [lo, hi] = refRaw.split(/[-–]/).map((x) => Number(x.trim()));
    const obs = f[14] ?? "";
    return {
      loinc_code: id[0] || null,
      analyte: id[1] || id[0] || "Unknown",
      value: f[5] ?? "",
      unit: f[6] || null,
      ref_low: Number.isFinite(lo) ? lo : null,
      ref_high: Number.isFinite(hi) ? hi : null,
      ref_text: refRaw || null,
      flag: f[8] || null,
      observed_at: obs
        ? `${obs.slice(0, 4)}-${obs.slice(4, 6)}-${obs.slice(6, 8)}T${obs.slice(8, 10) || "00"}:${obs.slice(10, 12) || "00"}:00Z`
        : null,
    };
  });
}
