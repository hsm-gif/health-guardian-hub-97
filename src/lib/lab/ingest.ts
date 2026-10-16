// Results from analyzers into lab_results, and worklists for analyzers that
// ask the host which tests to run (bidirectional mode). Protocol-neutral: the
// ASTM and HL7 endpoints convert their messages to IncomingSpecimen first.
// Takes the database client as a parameter (service role on the server, an
// in-memory fake in tests/unit/lab.test.mjs). Every lookup is limited to the
// analyzer's own lab (clinic_id): an analyzer never reaches another lab.

import { evaluateResult, loadEvalContext } from "./evaluate";
import { recordQc, type QcMaterial } from "./qc";

/* eslint-disable @typescript-eslint/no-explicit-any -- minimal client shape shared with the unit tests' fake */
type Db = { from: (table: string) => any };

export type AnalyzerRef = { id: string; clinic_id: string };

export type IncomingResult = {
  code: string;
  name: string | null;
  value: string;
  unit: string | null;
  refLow: number | null;
  refHigh: number | null;
  refText: string | null;
  flag: string | null;
  status: string | null;
  observedAt: string | null;
};

export type IncomingSpecimen = {
  specimenId: string;
  altSpecimenId?: string | null;
  results: IncomingResult[];
};

export type CriticalHit = {
  sampleId: string;
  clinicId: string;
  patientId: string | null;
  resultId: string | null;
  analyte: string;
  value: string;
  unit: string | null;
  flag: string;
};

export type SpecimenOutcome = {
  specimenId: string;
  outcome: "stored" | "qc" | "not_found" | "locked" | "rejected" | "empty";
  stored: number;
  unmapped: string[];
  /** Results at a critical value, to alert the prescriber (L7). */
  critical: CriticalHit[];
  /** Results held for a person to validate, with their reasons. */
  held: number;
};

type TestRow = {
  id: string;
  code: string;
  name_fr: string;
  loinc_code: string | null;
  unit: string | null;
  decimals: number;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  active: boolean;
};

type MappingRow = { test_id: string; analyzer_code: string; factor: number; send_orders: boolean };

async function lookups(db: Db, analyzer: AnalyzerRef) {
  const [{ data: tests }, { data: maps }] = await Promise.all([
    db.from("lab_tests").select("*").eq("clinic_id", analyzer.clinic_id),
    db.from("lab_analyzer_tests").select("*").eq("analyzer_id", analyzer.id),
  ]);
  const testById = new Map<string, TestRow>();
  const testByCode = new Map<string, TestRow>();
  for (const t of (tests ?? []) as TestRow[]) {
    testById.set(t.id, t);
    testByCode.set(t.code.toUpperCase(), t);
  }
  const mapByCode = new Map<string, MappingRow>();
  const mapByTest = new Map<string, MappingRow>();
  for (const m of (maps ?? []) as MappingRow[]) {
    mapByCode.set(m.analyzer_code.toUpperCase(), m);
    mapByTest.set(m.test_id, m);
  }
  return { testById, testByCode, mapByCode, mapByTest };
}

async function findSample(db: Db, analyzer: AnalyzerRef, ids: (string | null | undefined)[]) {
  for (const id of ids) {
    if (!id) continue;
    const { data } = await db
      .from("lab_samples")
      .select("id,sample_code,status,patient_id,patient_name,urgency,collected_at,clinic_id")
      .eq("sample_code", id)
      .eq("clinic_id", analyzer.clinic_id)
      .maybeSingle();
    if (data)
      return data as {
        id: string;
        sample_code: string;
        status: string;
        patient_id: string | null;
        patient_name: string;
        urgency: string;
        collected_at: string | null;
        clinic_id: string | null;
      };
  }
  return null;
}

async function isSigned(db: Db, sampleId: string): Promise<boolean> {
  const { data } = await db
    .from("lab_signatures")
    .select("id")
    .eq("sample_id", sampleId)
    .is("revoked_at", null)
    .maybeSingle();
  return Boolean(data);
}

/** Numeric value of a result ("1,25" accepted), null for text results. */
function numeric(value: string): number | null {
  const s = value.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

/** Stores the results of each specimen; returns what happened to each one. */
export async function ingestResults(
  db: Db,
  analyzer: AnalyzerRef,
  specimens: IncomingSpecimen[],
): Promise<SpecimenOutcome[]> {
  const { testById, testByCode, mapByCode } = await lookups(db, analyzer);
  const outcomes: SpecimenOutcome[] = [];
  // Control materials sent by the analyzer under their own code (L8).
  const { data: qcRows } = await db
    .from("lab_qc_materials")
    .select("*")
    .eq("clinic_id", analyzer.clinic_id);
  const qcMaterials = (
    (qcRows ?? []) as (QcMaterial & {
      qc_code: string | null;
      active: boolean;
      analyzer_id: string | null;
    })[]
  ).filter((m) => m.active && m.qc_code && (!m.analyzer_id || m.analyzer_id === analyzer.id));
  const resolveTest = (code: string) => {
    const map = mapByCode.get(code.toUpperCase());
    return (map && testById.get(map.test_id)) || testByCode.get(code.toUpperCase()) || null;
  };

  for (const sp of specimens) {
    const out: SpecimenOutcome = {
      specimenId: sp.specimenId,
      outcome: "stored",
      stored: 0,
      unmapped: [],
      critical: [],
      held: 0,
    };
    outcomes.push(out);
    const results = sp.results.filter((r) => r.value !== "" && !/^X/i.test(r.status ?? ""));
    if (!results.length) {
      out.outcome = "empty";
      continue;
    }
    const qcFor = qcMaterials.filter(
      (m) => m.qc_code!.toUpperCase() === sp.specimenId.toUpperCase(),
    );
    if (qcFor.length) {
      out.outcome = "qc";
      for (const r of results) {
        const test = resolveTest(r.code);
        const material = test && qcFor.find((m) => m.test_id === test.id);
        const map = mapByCode.get(r.code.toUpperCase());
        const raw = numeric(r.value);
        if (!material || raw === null) {
          out.unmapped.push(r.code);
          continue;
        }
        const value =
          map && map.factor !== 1 ? Number((raw * map.factor).toFixed(test.decimals ?? 2)) : raw;
        await recordQc(db, material, value, {
          measuredAt: r.observedAt ?? undefined,
          source: "analyzer",
          analyzerId: analyzer.id,
        });
        out.stored++;
      }
      continue;
    }
    const sample = await findSample(db, analyzer, [sp.specimenId, sp.altSpecimenId]);
    if (!sample) {
      out.outcome = "not_found";
      continue;
    }
    if (sample.status === "rejected") {
      out.outcome = "rejected";
      continue;
    }
    if (await isSigned(db, sample.id)) {
      out.outcome = "locked";
      continue;
    }

    const ctx = await loadEvalContext(db, sample, "patients");
    const rows = results.map((r) => {
      const map = mapByCode.get(r.code.toUpperCase());
      const test =
        (map && testById.get(map.test_id)) || testByCode.get(r.code.toUpperCase()) || null;
      if (!test) out.unmapped.push(r.code);
      const factor = map?.factor ?? 1;
      let value = r.value;
      let num = numeric(r.value);
      if (num !== null && factor !== 1) {
        num = Number((num * factor).toFixed(test?.decimals ?? 2));
        value = String(num);
      }
      const unit = factor !== 1 ? (test?.unit ?? r.unit) : (r.unit ?? test?.unit ?? null);
      // The analyzer's range is in its own unit: the catalogue's wins after a conversion.
      const refLow = factor !== 1 ? (test?.ref_low ?? null) : (r.refLow ?? test?.ref_low ?? null);
      const refHigh =
        factor !== 1 ? (test?.ref_high ?? null) : (r.refHigh ?? test?.ref_high ?? null);
      return {
        sample_id: sample.id,
        analyzer_id: analyzer.id,
        test_id: test?.id ?? null,
        loinc_code: test?.loinc_code ?? null,
        analyte: test?.name_fr ?? r.name ?? r.code,
        value,
        unit,
        ref_low: refLow,
        ref_high: refHigh,
        ref_text: (factor !== 1 ? test?.ref_text : (r.refText ?? test?.ref_text)) ?? null,
        ...evaluateResult(
          { testId: test?.id ?? null, value, analyzerFlag: r.flag, fromAnalyzer: true },
          ctx,
        ),
        observed_at: r.observedAt,
        status: "preliminary",
      };
    });

    // A rerun supersedes the previous unsigned result of the same test.
    for (const row of rows) {
      const q = db.from("lab_results").update({ status: "cancelled" }).eq("sample_id", sample.id);
      if (row.test_id) await q.eq("test_id", row.test_id).eq("status", "preliminary");
      else await q.eq("analyte", row.analyte).eq("status", "preliminary");
    }
    const { data: inserted, error } = await db
      .from("lab_results")
      .insert(rows)
      .select("id,analyte,value,unit,flag,critical,autoverified");
    if (error) throw new Error(error.message);
    out.stored = rows.length;
    for (const r of (inserted ?? []) as {
      id: string;
      analyte: string;
      value: string;
      unit: string | null;
      flag: string | null;
      critical: boolean;
      autoverified: boolean;
    }[]) {
      if (!r.autoverified) out.held++;
      if (r.critical) {
        out.critical.push({
          sampleId: sample.id,
          clinicId: analyzer.clinic_id,
          patientId: sample.patient_id,
          resultId: r.id,
          analyte: r.analyte,
          value: r.value,
          unit: r.unit,
          flag: r.flag ?? "",
        });
      }
    }

    const testIds = [...new Set(rows.map((r) => r.test_id).filter(Boolean))] as string[];
    if (testIds.length) {
      await db
        .from("lab_sample_tests")
        .update({ status: "resulted" })
        .eq("sample_id", sample.id)
        .in("test_id", testIds);
    }
    if (["collected", "received", "in_progress"].includes(sample.status)) {
      await db.from("lab_samples").update({ status: "analyzed" }).eq("id", sample.id);
    }
  }
  return outcomes;
}

export type WorklistEntry = {
  specimenId: string;
  found: boolean;
  patientId: string | null;
  lastName: string;
  firstName: string;
  birthDate: string | null;
  sex: "M" | "F" | null;
  priority: "routine" | "stat";
  collectedAt: string | null;
  tests: { code: string; name: string; testId: string }[];
};

/** Splits "Amina Benali" into first and last name (last word = last name). */
export function splitName(full: string): { firstName: string; lastName: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: "", lastName: parts[0] ?? "" };
  return { firstName: parts.slice(0, -1).join(" "), lastName: parts[parts.length - 1] };
}

/**
 * The tests this analyzer must run on each tube: the tests requested for the
 * sample that have a code on this analyzer (send_orders). Patient identity
 * only (name, birth date, sex): never the record. Marks the tests "sent".
 */
export async function buildWorklist(
  db: Db,
  analyzer: AnalyzerRef,
  specimenIds: string[],
): Promise<WorklistEntry[]> {
  const { testById, mapByTest } = await lookups(db, analyzer);
  const out: WorklistEntry[] = [];
  for (const id of specimenIds) {
    const sample = await findSample(db, analyzer, [id]);
    const entry: WorklistEntry = {
      specimenId: id,
      found: false,
      patientId: null,
      lastName: "",
      firstName: "",
      birthDate: null,
      sex: null,
      priority: "routine",
      collectedAt: null,
      tests: [],
    };
    out.push(entry);
    if (!sample || sample.status === "rejected" || sample.status === "validated") continue;
    if (await isSigned(db, sample.id)) continue;

    const { data: requested } = await db
      .from("lab_sample_tests")
      .select("id,test_id,status")
      .eq("sample_id", sample.id)
      .in("status", ["requested", "sent"]);
    for (const rq of (requested ?? []) as { id: string; test_id: string }[]) {
      const map = mapByTest.get(rq.test_id);
      const test = testById.get(rq.test_id);
      if (!map || !map.send_orders || !test || !test.active) continue;
      entry.tests.push({ code: map.analyzer_code, name: test.name_fr, testId: test.id });
    }
    entry.found = true;
    entry.priority = sample.urgency === "urgent" ? "stat" : "routine";
    entry.collectedAt = sample.collected_at;
    let identity = { full_name: sample.patient_name, date_of_birth: null, gender: null } as {
      full_name: string;
      date_of_birth: string | null;
      gender: string | null;
    };
    if (sample.patient_id) {
      const { data: p } = await db
        .from("patients")
        .select("full_name,date_of_birth,gender")
        .eq("id", sample.patient_id)
        .maybeSingle();
      if (p) identity = p;
      entry.patientId = sample.patient_id;
    }
    const name = splitName(identity.full_name || sample.patient_name);
    entry.firstName = name.firstName;
    entry.lastName = name.lastName;
    entry.birthDate = identity.date_of_birth;
    entry.sex = identity.gender === "male" ? "M" : identity.gender === "female" ? "F" : null;

    if (entry.tests.length) {
      await db
        .from("lab_sample_tests")
        .update({ status: "sent" })
        .eq("sample_id", sample.id)
        .in(
          "test_id",
          entry.tests.map((t) => t.testId),
        )
        .eq("status", "requested");
    }
  }
  return out;
}
