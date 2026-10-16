// Result validation (docs/LABORATOIRE-PLAN.md, L7): reference interval by sex
// and age, abnormal and critical flags, delta check against the patient's
// previous result, and autoverification rules in the spirit of CLSI AUTO15.
// Pure functions, used by the server (evaluate.server.ts) and tested in
// tests/unit/lab.test.mjs. Intervals, critical limits and delta limits are
// the lab's own, « à valider par le biologiste ».

export type Sex = "M" | "F" | null;

export type RangeRow = {
  sex: Sex;
  age_min_days: number | null;
  age_max_days: number | null;
  ref_low: number | null;
  ref_high: number | null;
  critical_low: number | null;
  critical_high: number | null;
};

export type TestRules = {
  ref_low: number | null;
  ref_high: number | null;
  critical_low: number | null;
  critical_high: number | null;
  /** Largest accepted change since the previous result, in percent. */
  delta_percent: number | null;
  /** The previous result counts only if it is this recent. */
  delta_days: number | null;
  autoverify: boolean;
};

export type Interval = {
  low: number | null;
  high: number | null;
  criticalLow: number | null;
  criticalHigh: number | null;
};

/** Age in whole days on a given date, null when the birth date is unknown. */
export function ageInDays(birthDate: string | null, at: Date = new Date()): number | null {
  if (!birthDate) return null;
  const b = new Date(`${birthDate.slice(0, 10)}T00:00:00Z`).getTime();
  if (!Number.isFinite(b)) return null;
  return Math.floor((at.getTime() - b) / 86_400_000);
}

/**
 * The interval that applies to this patient: the most specific row (sex and
 * age band) wins; the test's own interval is the fallback.
 */
export function pickInterval(
  test: TestRules,
  ranges: RangeRow[],
  sex: Sex,
  ageDays: number | null,
): Interval {
  const fits = ranges.filter(
    (r) =>
      (r.sex === null || r.sex === sex) &&
      (r.age_min_days === null || (ageDays !== null && ageDays >= r.age_min_days)) &&
      (r.age_max_days === null || (ageDays !== null && ageDays <= r.age_max_days)),
  );
  const score = (r: RangeRow) =>
    (r.sex ? 2 : 0) + (r.age_min_days !== null || r.age_max_days !== null ? 1 : 0);
  const best = fits.sort((a, b) => score(b) - score(a))[0];
  return {
    low: best?.ref_low ?? test.ref_low,
    high: best?.ref_high ?? test.ref_high,
    criticalLow: best?.critical_low ?? test.critical_low,
    criticalHigh: best?.critical_high ?? test.critical_high,
  };
}

/** Numeric value of a result ("1,25", "<0.5" → 0.5 is not numeric: null). */
export function numericValue(value: string): number | null {
  const s = value.trim().replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** "LL" / "L" / "H" / "HH" (critical doubled), or null inside the interval. */
export function flagFor(value: number | null, i: Interval): "LL" | "L" | "H" | "HH" | null {
  if (value === null) return null;
  if (i.criticalLow !== null && value <= i.criticalLow) return "LL";
  if (i.criticalHigh !== null && value >= i.criticalHigh) return "HH";
  if (i.low !== null && value < i.low) return "L";
  if (i.high !== null && value > i.high) return "H";
  return null;
}

export function isCritical(flag: string | null): boolean {
  return flag === "LL" || flag === "HH";
}

/**
 * Delta check: relative change from the previous result. Fails when it is
 * larger than the allowed percentage and the previous result is recent enough.
 */
export function deltaCheck(
  current: number | null,
  previous: { value: number | null; at: string } | null,
  rules: Pick<TestRules, "delta_percent" | "delta_days">,
  now: Date = new Date(),
): { failed: boolean; changePercent: number | null } {
  if (current === null || !previous || previous.value === null || rules.delta_percent === null) {
    return { failed: false, changePercent: null };
  }
  const days = (now.getTime() - new Date(previous.at).getTime()) / 86_400_000;
  if (rules.delta_days !== null && days > rules.delta_days)
    return { failed: false, changePercent: null };
  const base = Math.abs(previous.value);
  if (base === 0) return { failed: current !== 0, changePercent: null };
  const change = (Math.abs(current - previous.value) / base) * 100;
  return { failed: change > rules.delta_percent, changePercent: Math.round(change * 10) / 10 };
}

/** Flags sent by analyzers that must always hold a result for review. */
const HOLD_FLAGS = /^(A|AA|<|>|W|E|\*|ERR|HH|LL)$/i;

export type AutoverifyInput = {
  value: string;
  analyzerFlag: string | null;
  computedFlag: string | null;
  deltaFailed: boolean;
  fromAnalyzer: boolean;
  qcRejected: boolean;
  rules: Pick<TestRules, "autoverify">;
};

export type HoldReason =
  | "not_enabled"
  | "manual_entry"
  | "not_numeric"
  | "analyzer_flag"
  | "critical"
  | "delta"
  | "qc_rejected";

/**
 * Autoverification: a result is technically validated without a person only
 * when every rule passes; otherwise the reasons tell the technician why it is
 * held. The biologist still signs the report.
 */
export function autoverify(i: AutoverifyInput): { ok: boolean; reasons: HoldReason[] } {
  const reasons: HoldReason[] = [];
  if (!i.rules.autoverify) reasons.push("not_enabled");
  if (!i.fromAnalyzer) reasons.push("manual_entry");
  if (numericValue(i.value) === null) reasons.push("not_numeric");
  if (i.analyzerFlag && HOLD_FLAGS.test(i.analyzerFlag.trim())) reasons.push("analyzer_flag");
  if (isCritical(i.computedFlag)) reasons.push("critical");
  if (i.deltaFailed) reasons.push("delta");
  if (i.qcRejected) reasons.push("qc_rejected");
  return { ok: reasons.length === 0, reasons };
}
