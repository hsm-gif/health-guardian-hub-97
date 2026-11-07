// É5 / 3.8 — Vaccination record: status of each dose of the national calendar
// (public.vaccine_calendar) for a patient. Pure, tested in
// tests/unit/vaccination-schedule.test.mjs. Same windows as the reminders
// sent by send_vaccination_reminders (7 days ahead).

/** Version of the calendar (date of the last ministerial order), the unit of its medical validation (content_validations). */
export const VACCINE_CALENDAR_VERSION = "2026-04-28";

export type CalendarDose = {
  code: string;
  sort: number;
  age_months: number;
  vaccine: string;
  repeat_months: number | null;
};

export type GivenDose = { calendar_code: string | null; administered_on: string };

/** not_recorded: due more than a year ago with nothing recorded (often given before the record existed). */
export type DoseStatus = "done" | "overdue" | "due_soon" | "upcoming" | "not_recorded";

export type DoseRow<T extends CalendarDose> = {
  dose: T;
  status: DoseStatus;
  /** ISO date (yyyy-mm-dd) the dose is due; for a repeated booster, the next one. */
  dueOn: string;
  givenOn: string | null;
};

const DUE_SOON_DAYS = 7;
const OVERDUE_DAYS = 365;

/** Adds months to an ISO date, clamping to the end of the month (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = total % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(d, last))).toISOString().slice(0, 10);
}

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);
}

export function vaccinationStatus<T extends CalendarDose>(
  calendar: T[],
  birthDate: string,
  given: GivenDose[],
  today: string,
): DoseRow<T>[] {
  return [...calendar]
    .sort((a, b) => a.sort - b.sort)
    .map((dose) => {
      const doses = given
        .filter((g) => g.calendar_code === dose.code)
        .map((g) => g.administered_on.slice(0, 10))
        .sort();
      const last = doses.at(-1) ?? null;
      let dueOn = addMonths(birthDate, dose.age_months);
      if (dose.repeat_months && last) {
        // Booster every N months: next due after the last dose given.
        dueOn = addMonths(last, dose.repeat_months);
      } else if (last) {
        return { dose, status: "done" as const, dueOn, givenOn: last };
      }
      const days = daysBetween(today, dueOn);
      const status: DoseStatus =
        days < -OVERDUE_DAYS && !last
          ? "not_recorded"
          : days < 0
            ? "overdue"
            : days <= DUE_SOON_DAYS
              ? "due_soon"
              : "upcoming";
      return { dose, status, dueOn, givenOn: last };
    });
}

/** Counters for the summary badge of the record. */
export function vaccinationSummary(rows: DoseRow<CalendarDose>[]) {
  return {
    done: rows.filter((r) => r.status === "done").length,
    overdue: rows.filter((r) => r.status === "overdue").length,
    dueSoon: rows.filter((r) => r.status === "due_soon").length,
  };
}
