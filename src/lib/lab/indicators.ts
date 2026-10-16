// Lab quality indicators (docs/LABORATOIRE-PLAN.md, L10), computed over a
// period from data the lab already records: turnaround time (reception, or
// collection, to the biologist's signature), share of samples within the
// turnaround promised in the catalogue, rejected samples, critical values
// and the delay of the call to the doctor, rejected controls,
// autoverification.

export type IndSample = {
  id: string;
  collected_at: string;
  received_at: string | null;
  validated_at: string | null;
  urgency: string;
  status: string;
};

export type IndInput = {
  samples: IndSample[];
  requested: { sample_id: string; test_id: string }[];
  tests: { id: string; turnaround_hours: number | null }[];
  alerts: { created_at: string; called_at: string | null }[];
  qc: { status: string }[];
  results: { autoverified: boolean }[];
};

export type Indicators = {
  samples: number;
  validated: number;
  rejectedRate: number | null;
  tatMedianH: number | null;
  tatP90H: number | null;
  urgentTatMedianH: number | null;
  withinTarget: number | null;
  withTarget: number;
  critical: number;
  criticalCalledRate: number | null;
  criticalCallMedianMin: number | null;
  qcRejectedRate: number | null;
  autoverifiedRate: number | null;
};

const HOUR = 3_600_000;
const round1 = (n: number) => Math.round(n * 10) / 10;
const rate = (part: number, all: number) => (all ? round1((part / all) * 100) : null);

/** Percentile by nearest rank (p in 0..100); null for an empty list. */
export function percentile(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
}

/** Hours from reception (collection when not recorded) to signature. */
export function turnaroundHours(s: IndSample): number | null {
  if (!s.validated_at) return null;
  const start = Date.parse(s.received_at ?? s.collected_at);
  const end = Date.parse(s.validated_at);
  return end >= start ? (end - start) / HOUR : null;
}

export function computeIndicators(input: IndInput): Indicators {
  const tat = new Map<string, number>();
  for (const s of input.samples) {
    const h = turnaroundHours(s);
    if (h !== null) tat.set(s.id, h);
  }
  const all = [...tat.values()];
  const urgent = input.samples
    .filter((s) => s.urgency === "urgent" && tat.has(s.id))
    .map((s) => tat.get(s.id)!);

  // The promise of a sample is the longest turnaround of its requested tests.
  const tatOf = new Map(input.tests.map((t) => [t.id, t.turnaround_hours]));
  const target = new Map<string, number>();
  for (const r of input.requested) {
    const h = tatOf.get(r.test_id);
    if (h && h > 0) target.set(r.sample_id, Math.max(target.get(r.sample_id) ?? 0, h));
  }
  let withTarget = 0;
  let within = 0;
  for (const [id, h] of tat) {
    const goal = target.get(id);
    if (goal === undefined) continue;
    withTarget++;
    if (h <= goal) within++;
  }

  const called = input.alerts.filter((a) => a.called_at);
  const delays = called
    .map((a) => (Date.parse(a.called_at!) - Date.parse(a.created_at)) / 60_000)
    .filter((m) => m >= 0);

  const med = percentile(all, 50);
  const p90 = percentile(all, 90);
  const umed = percentile(urgent, 50);
  const cmed = percentile(delays, 50);
  return {
    samples: input.samples.length,
    validated: tat.size,
    rejectedRate: rate(
      input.samples.filter((s) => s.status === "rejected").length,
      input.samples.length,
    ),
    tatMedianH: med === null ? null : round1(med),
    tatP90H: p90 === null ? null : round1(p90),
    urgentTatMedianH: umed === null ? null : round1(umed),
    withinTarget: rate(within, withTarget),
    withTarget,
    critical: input.alerts.length,
    criticalCalledRate: rate(called.length, input.alerts.length),
    criticalCallMedianMin: cmed === null ? null : Math.round(cmed),
    qcRejectedRate: rate(input.qc.filter((q) => q.status === "rejected").length, input.qc.length),
    autoverifiedRate: rate(
      input.results.filter((r) => r.autoverified).length,
      input.results.length,
    ),
  };
}
