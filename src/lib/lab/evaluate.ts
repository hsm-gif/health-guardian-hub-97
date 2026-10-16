// Evaluation of new results before they are stored (docs/LABORATOIRE-PLAN.md,
// L7): interval of the patient's sex and age, abnormal and critical flags,
// delta check against the previous validated result of the same test in the
// same lab, autoverification. Used for analyzer results (ingest.ts, service
// client) and manual entry (lab-results.functions.ts, the user's client).
// The database client is a parameter so that tests run on an in-memory fake.
import {
  ageInDays,
  autoverify,
  deltaCheck,
  flagFor,
  isCritical,
  numericValue,
  pickInterval,
  type HoldReason,
  type RangeRow,
  type Sex,
  type TestRules,
} from "./validation";

/* eslint-disable @typescript-eslint/no-explicit-any -- minimal client shape shared with the unit tests' fake */
type Db = { from: (table: string) => any };

export type EvalTest = TestRules & {
  id: string;
  /** L11: qualitative parameters (Négatif / Positif…) and their normal answers. */
  result_type?: string;
  normal_choices?: string[];
};

/**
 * Flag of a qualitative answer: A (abnormal) when it is not one of the
 * normal answers of the parameter, compared without case or accents.
 */
export function choiceFlag(value: string, normal: string[]): string | null {
  if (!normal.length || !value.trim()) return null;
  const key = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  return normal.some((n) => key(n) === key(value)) ? null : "A";
}

export type EvalContext = {
  sex: Sex;
  ageDays: number | null;
  tests: Map<string, EvalTest>;
  ranges: Map<string, RangeRow[]>;
  previous: Map<string, { value: number | null; at: string }>;
  /** Tests whose latest quality control of the day was rejected (L8). */
  qcRejected: Set<string>;
};

export type EvalSample = { id: string; clinic_id: string | null; patient_id: string | null };

/**
 * Everything the evaluation needs for one sample. `patientSource` is
 * "patients" on the server (service client) and "lab_patients" for a lab
 * user (identity view: name, birth date, sex only).
 */
export async function loadEvalContext(
  db: Db,
  sample: EvalSample,
  patientSource: "patients" | "lab_patients",
  now: Date = new Date(),
): Promise<EvalContext> {
  const ctx: EvalContext = {
    sex: null,
    ageDays: null,
    tests: new Map(),
    ranges: new Map(),
    previous: new Map(),
    qcRejected: new Set(),
  };
  if (sample.clinic_id) {
    const { data: tests } = await db
      .from("lab_tests")
      .select("*")
      .eq("clinic_id", sample.clinic_id);
    for (const t of (tests ?? []) as EvalTest[]) {
      ctx.tests.set(t.id, {
        id: t.id,
        ref_low: t.ref_low ?? null,
        ref_high: t.ref_high ?? null,
        critical_low: t.critical_low ?? null,
        critical_high: t.critical_high ?? null,
        delta_percent: t.delta_percent ?? null,
        delta_days: t.delta_days ?? null,
        autoverify: Boolean(t.autoverify),
        result_type: t.result_type ?? "numeric",
        normal_choices: t.normal_choices ?? [],
      });
    }
    const ids = [...ctx.tests.keys()];
    if (ids.length) {
      const { data: ranges } = await db.from("lab_test_ranges").select("*").in("test_id", ids);
      for (const r of (ranges ?? []) as (RangeRow & { test_id: string })[]) {
        const list = ctx.ranges.get(r.test_id) ?? [];
        list.push(r);
        ctx.ranges.set(r.test_id, list);
      }
      ctx.qcRejected = await rejectedQcTests(db, sample.clinic_id, now);
    }
  }
  if (sample.patient_id) {
    const { data: p } = await db
      .from(patientSource)
      .select("id,date_of_birth,gender")
      .eq("id", sample.patient_id)
      .maybeSingle();
    if (p) {
      ctx.sex = p.gender === "male" ? "M" : p.gender === "female" ? "F" : null;
      ctx.ageDays = ageInDays(p.date_of_birth ?? null, now);
    }
    if (sample.clinic_id) {
      const { data: samples } = await db
        .from("lab_samples")
        .select("id")
        .eq("patient_id", sample.patient_id)
        .eq("clinic_id", sample.clinic_id);
      const others = ((samples ?? []) as { id: string }[])
        .map((s) => s.id)
        .filter((id) => id !== sample.id);
      if (others.length) {
        const { data: prev } = await db
          .from("lab_results")
          .select("test_id,value,observed_at,created_at,status")
          .in("sample_id", others)
          .eq("status", "final");
        for (const r of (prev ?? []) as {
          test_id: string | null;
          value: string;
          observed_at: string | null;
          created_at: string;
        }[]) {
          if (!r.test_id) continue;
          const at = r.observed_at ?? r.created_at;
          const known = ctx.previous.get(r.test_id);
          if (!known || known.at < at)
            ctx.previous.set(r.test_id, { value: numericValue(r.value), at });
        }
      }
    }
  }
  return ctx;
}

/** Tests whose most recent quality control today (lab time) was rejected. */
export async function rejectedQcTests(
  db: Db,
  clinicId: string,
  now: Date = new Date(),
): Promise<Set<string>> {
  const out = new Set<string>();
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const { data: materials } = await db
    .from("lab_qc_materials")
    .select("id,test_id")
    .eq("clinic_id", clinicId);
  const byMaterial = new Map(
    ((materials ?? []) as { id: string; test_id: string }[]).map((m) => [m.id, m.test_id]),
  );
  if (!byMaterial.size) return out;
  const { data: qc } = await db
    .from("lab_qc_results")
    .select("material_id,status,measured_at")
    .eq("clinic_id", clinicId);
  const latest = new Map<string, { status: string; at: string }>();
  for (const q of (qc ?? []) as { material_id: string; status: string; measured_at: string }[]) {
    if (q.measured_at < since) continue;
    const test = byMaterial.get(q.material_id);
    if (!test) continue;
    // The latest control of each material decides; any rejected material holds the test.
    const key = q.material_id;
    const known = latest.get(key);
    if (!known || known.at < q.measured_at)
      latest.set(key, { status: q.status, at: q.measured_at });
  }
  for (const [material, q] of latest)
    if (q.status === "rejected") out.add(byMaterial.get(material)!);
  return out;
}

export type Evaluation = {
  flag: string | null;
  analyzer_flag: string | null;
  critical: boolean;
  delta_failed: boolean;
  delta_change_percent: number | null;
  hold_reasons: HoldReason[];
  autoverified: boolean;
  technical_validated_at: string | null;
};

/** Flags and validation state of one new result. */
export function evaluateResult(
  input: {
    testId: string | null;
    value: string;
    analyzerFlag: string | null;
    fromAnalyzer: boolean;
  },
  ctx: EvalContext,
  now: Date = new Date(),
): Evaluation {
  const test = input.testId ? ctx.tests.get(input.testId) : undefined;
  const num = numericValue(input.value);
  const analyzerFlag =
    input.analyzerFlag && !/^N$/i.test(input.analyzerFlag.trim())
      ? input.analyzerFlag.trim()
      : null;
  const interval = test
    ? pickInterval(test, ctx.ranges.get(test.id) ?? [], ctx.sex, ctx.ageDays)
    : { low: null, high: null, criticalLow: null, criticalHigh: null };
  const computed = flagFor(num, interval);
  // Without any limit of its own (or for a text result), the lab keeps the
  // analyzer's flag; otherwise the flag follows the patient's interval.
  const hasLimits = [interval.low, interval.high, interval.criticalLow, interval.criticalHigh].some(
    (v) => v !== null,
  );
  const qualitative = test?.result_type === "choice";
  const flag = qualitative
    ? (choiceFlag(input.value, test?.normal_choices ?? []) ?? analyzerFlag)
    : num !== null && hasLimits
      ? computed
      : analyzerFlag;
  const delta = test
    ? deltaCheck(num, ctx.previous.get(test.id) ?? null, test, now)
    : { failed: false, changePercent: null };
  const verdict = autoverify({
    value: input.value,
    analyzerFlag,
    computedFlag: computed,
    deltaFailed: delta.failed,
    fromAnalyzer: input.fromAnalyzer,
    qcRejected: test ? ctx.qcRejected.has(test.id) : false,
    rules: { autoverify: test?.autoverify ?? false },
  });
  return {
    flag,
    analyzer_flag: input.analyzerFlag?.trim() || null,
    critical: isCritical(computed),
    delta_failed: delta.failed,
    delta_change_percent: delta.changePercent,
    hold_reasons: verdict.reasons,
    autoverified: verdict.ok,
    technical_validated_at: verdict.ok ? now.toISOString() : null,
  };
}
