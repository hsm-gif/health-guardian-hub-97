// Internal quality control (docs/LABORATOIRE-PLAN.md, L8): Westgard
// multirules on the z-score of each control value against the target mean
// and standard deviation of the control material (lot), and storage of the
// control results, entered by hand or sent by an analyzer. A rejected control
// holds the autoverification of the test (evaluate.ts) until a new control
// passes. Targets come from the lab (or the control's insert), « à valider
// par le biologiste ».

/* eslint-disable @typescript-eslint/no-explicit-any -- minimal client shape shared with the unit tests' fake */
type Db = { from: (table: string) => any };

export type WestgardRule = "1-2s" | "1-3s" | "2-2s" | "R-4s" | "4-1s" | "10x";

export type QcVerdict = {
  z: number;
  status: "accepted" | "warning" | "rejected";
  rules: WestgardRule[];
};

export function zScore(value: number, mean: number, sd: number): number {
  return Math.round(((value - mean) / sd) * 100) / 100;
}

/**
 * Westgard rules for a new control value. `previous` holds the earlier
 * z-scores of the same material, most recent first. 1-2s is a warning; the
 * other rules reject the run.
 */
export function westgard(z: number, previous: number[]): QcVerdict {
  const rules: WestgardRule[] = [];
  const side = Math.sign(z);
  const last = previous[0];
  if (Math.abs(z) > 3) rules.push("1-3s");
  if (last !== undefined && Math.abs(z) > 2 && Math.abs(last) > 2 && Math.sign(last) === side)
    rules.push("2-2s");
  if (
    last !== undefined &&
    Math.sign(last) === -side &&
    Math.abs(z - last) > 4 &&
    Math.abs(z) > 2 &&
    Math.abs(last) > 2
  ) {
    rules.push("R-4s");
  }
  const four = [z, ...previous.slice(0, 3)];
  if (
    four.length === 4 &&
    four.every((v) => Math.abs(v) > 1 && Math.sign(v) === side) &&
    side !== 0
  )
    rules.push("4-1s");
  const ten = [z, ...previous.slice(0, 9)];
  if (ten.length === 10 && side !== 0 && ten.every((v) => Math.sign(v) === side)) rules.push("10x");
  if (rules.length) return { z, status: "rejected", rules };
  if (Math.abs(z) > 2) return { z, status: "warning", rules: ["1-2s"] };
  return { z, status: "accepted", rules: [] };
}

/** Mean and standard deviation of a series (for the chart and to set targets). */
export function stats(values: number[]): { mean: number; sd: number; cv: number } | null {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1));
  return { mean, sd, cv: mean ? (sd / Math.abs(mean)) * 100 : 0 };
}

export type QcMaterial = {
  id: string;
  clinic_id: string;
  test_id: string;
  target_mean: number;
  target_sd: number;
};

/**
 * Stores one control value with its Westgard verdict. `db` writes with the
 * service role: control results are never written by a browser directly,
 * so their verdict cannot be forged.
 */
export async function recordQc(
  db: Db,
  material: QcMaterial,
  value: number,
  opts: {
    measuredAt?: string;
    source: "manual" | "analyzer";
    enteredBy?: string | null;
    analyzerId?: string | null;
  },
): Promise<QcVerdict & { id: string | null }> {
  const { data: prev } = await db
    .from("lab_qc_results")
    .select("z,measured_at")
    .eq("material_id", material.id)
    .order("measured_at", { ascending: false })
    .limit(9);
  const previous = ((prev ?? []) as { z: number }[]).map((p) => Number(p.z));
  const verdict = westgard(
    zScore(value, Number(material.target_mean), Number(material.target_sd)),
    previous,
  );
  const { data: row } = await db
    .from("lab_qc_results")
    .insert({
      material_id: material.id,
      clinic_id: material.clinic_id,
      value,
      z: verdict.z,
      status: verdict.status,
      rules: verdict.rules,
      source: opts.source,
      entered_by: opts.enteredBy ?? null,
      analyzer_id: opts.analyzerId ?? null,
      measured_at: opts.measuredAt ?? new Date().toISOString(),
    })
    .select("id")
    .single();
  return { ...verdict, id: row?.id ?? null };
}
