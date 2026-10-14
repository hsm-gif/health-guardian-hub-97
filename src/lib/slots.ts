// Free appointment slots (É5 / 3.2). Pure functions, shared by the server
// (slots.functions.ts) and the unit tests (tests/unit/slots.test.mjs).
// All instants are UTC; a doctor's hours are local Algerian time, UTC+1 all
// year (no daylight saving).

export const ALGERIA_UTC_OFFSET_MINUTES = 60;
const MINUTE = 60_000;
const DAY = 86_400_000;

export type Availability = {
  weekday: number; // 0 = Sunday … 6 = Saturday
  start_time: string; // "09:00" or "09:00:00", local time
  end_time: string;
  slot_minutes: number;
};
export type Busy = { starts_at: string; ends_at: string };

/**
 * Hours used for a doctor who has not set any: the fixed times the booking page
 * offered before 3.2, Saturday to Thursday (Friday is the weekend in Algeria).
 */
export const DEFAULT_AVAILABILITY: Availability[] = [0, 1, 2, 3, 4, 6].flatMap((weekday) => [
  { weekday, start_time: "09:00", end_time: "12:00", slot_minutes: 30 },
  { weekday, start_time: "14:00", end_time: "17:30", slot_minutes: 30 },
]);

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Local date "YYYY-MM-DD" of an instant, in a fixed UTC offset. */
export function localDate(instant: Date, offsetMinutes = ALGERIA_UTC_OFFSET_MINUTES): string {
  return new Date(instant.getTime() + offsetMinutes * MINUTE).toISOString().slice(0, 10);
}

/**
 * Free slot start times (ISO, UTC) from `from` for `days` local days. A slot is
 * free when it does not overlap any busy period, starts at least `leadMinutes`
 * after `now`, and fits inside the availability window.
 */
export function computeFreeSlots(opts: {
  availability: Availability[];
  busy: Busy[];
  from: Date;
  days: number;
  now: Date;
  leadMinutes?: number;
  offsetMinutes?: number;
  /** Length needed, e.g. a consultation reason longer than one slot. */
  durationMinutes?: number;
}): string[] {
  const offset = opts.offsetMinutes ?? ALGERIA_UTC_OFFSET_MINUTES;
  const earliest = opts.now.getTime() + (opts.leadMinutes ?? 60) * MINUTE;
  const busy = opts.busy.map((b) => [Date.parse(b.starts_at), Date.parse(b.ends_at)] as const);
  const firstLocalMidnightUtc =
    Date.parse(`${localDate(opts.from, offset)}T00:00:00Z`) - offset * MINUTE;

  const out: string[] = [];
  for (let d = 0; d < opts.days; d++) {
    const dayStart = firstLocalMidnightUtc + d * DAY;
    const weekday = new Date(dayStart + offset * MINUTE).getUTCDay();
    const windows = opts.availability
      .filter((a) => a.weekday === weekday)
      .sort((a, b) => toMinutes(a.start_time) - toMinutes(b.start_time));
    for (const w of windows) {
      const step = w.slot_minutes;
      const length = Math.max(step, opts.durationMinutes ?? step);
      const end = dayStart + toMinutes(w.end_time) * MINUTE;
      for (
        let t = dayStart + toMinutes(w.start_time) * MINUTE;
        t + length * MINUTE <= end;
        t += step * MINUTE
      ) {
        const slotEnd = t + length * MINUTE;
        if (t < earliest) continue;
        if (busy.some(([s, e]) => s < slotEnd && e > t)) continue;
        out.push(new Date(t).toISOString());
      }
    }
  }
  return [...new Set(out)].sort();
}
