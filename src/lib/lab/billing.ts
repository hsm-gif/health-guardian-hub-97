// Invoice of a sample (docs/LABORATOIRE-PLAN.md, L10): one line per
// requested test at its catalogue price, split between the payer (CNAS,
// CASNOS, mutual insurance) and the patient by the coverage rate of the
// agreement. The rate is entered by the lab for each invoice: it depends on
// the agreement and on the patient's situation (chronic disease, etc.), so
// none is assumed here. The database recomputes the shares
// (migration 20261016230000_lab_management.sql).

export type Payer = "self" | "cnas" | "casnos" | "mutual" | "other";
export const PAYERS: Payer[] = ["self", "cnas", "casnos", "mutual", "other"];

export type BillableTest = { code: string; name: string; price: number };

export type InvoiceDraft = {
  items: {
    code: string;
    label: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }[];
  subtotal: number;
  total: number;
  coverage_percent: number;
  payer_amount: number;
  patient_amount: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Payer and patient shares of a total (same rounding as the database). */
export function coverageSplit(
  total: number,
  payer: Payer,
  percent: number,
): { payer: number; patient: number; percent: number } {
  const p = payer === "self" ? 0 : Math.min(100, Math.max(0, percent));
  const share = round2((total * p) / 100);
  return { payer: share, patient: round2(total - share), percent: p };
}

/** Lines and totals of a sample's invoice. */
export function invoiceFromTests(
  tests: BillableTest[],
  payer: Payer,
  percent: number,
): InvoiceDraft {
  const items = tests.map((t) => ({
    code: t.code,
    label: t.name,
    quantity: 1,
    unit_price: round2(Number(t.price)),
    line_total: round2(Number(t.price)),
  }));
  const subtotal = round2(items.reduce((s, i) => s + i.line_total, 0));
  const split = coverageSplit(subtotal, payer, percent);
  return {
    items,
    subtotal,
    total: subtotal,
    coverage_percent: split.percent,
    payer_amount: split.payer,
    patient_amount: split.patient,
  };
}
