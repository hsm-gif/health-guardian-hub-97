// Reagent stock (docs/LABORATOIRE-PLAN.md, L10): usable quantity per
// reagent, alerts for low stock and for lots expired or close to expiry, and
// the lot to use first (first expired, first out).

export type ReagentLot = {
  id: string;
  reagent_id: string;
  lot: string;
  expires_on: string | null;
  quantity: number;
};

export type Reagent = { id: string; name: string; min_stock: number; active: boolean };

export type StockAlert =
  | { kind: "low"; reagentId: string; available: number; min: number }
  | { kind: "expired"; reagentId: string; lotId: string; lot: string; quantity: number }
  | { kind: "expiring"; reagentId: string; lotId: string; lot: string; days: number };

const DAY = 86_400_000;

/** Whole days from `today` (YYYY-MM-DD) to `date`; negative when past. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
}

/** Quantity of the lots that can still be used (not expired). */
export function available(lots: ReagentLot[], today: string): number {
  return lots
    .filter((l) => !l.expires_on || daysUntil(l.expires_on, today) >= 0)
    .reduce((s, l) => s + Number(l.quantity), 0);
}

/** First expired, first out: the usable lot with stock that expires first. */
export function lotToUse(lots: ReagentLot[], today: string): ReagentLot | null {
  return (
    lots
      .filter(
        (l) => Number(l.quantity) > 0 && (!l.expires_on || daysUntil(l.expires_on, today) >= 0),
      )
      .sort((a, b) => (a.expires_on ?? "9999").localeCompare(b.expires_on ?? "9999"))[0] ?? null
  );
}

/**
 * Alerts of the active reagents: stock at or under the minimum, lots
 * expired with stock left (to discard), lots expiring within `warnDays`.
 */
export function stockAlerts(
  reagents: Reagent[],
  lots: ReagentLot[],
  today: string,
  warnDays = 30,
): StockAlert[] {
  const out: StockAlert[] = [];
  for (const r of reagents.filter((x) => x.active)) {
    const mine = lots.filter((l) => l.reagent_id === r.id);
    const qty = available(mine, today);
    if (Number(r.min_stock) > 0 && qty <= Number(r.min_stock))
      out.push({ kind: "low", reagentId: r.id, available: qty, min: Number(r.min_stock) });
    for (const l of mine) {
      if (!l.expires_on || Number(l.quantity) <= 0) continue;
      const days = daysUntil(l.expires_on, today);
      if (days < 0)
        out.push({
          kind: "expired",
          reagentId: r.id,
          lotId: l.id,
          lot: l.lot,
          quantity: Number(l.quantity),
        });
      else if (days <= warnDays)
        out.push({ kind: "expiring", reagentId: r.id, lotId: l.id, lot: l.lot, days });
    }
  }
  return out;
}
