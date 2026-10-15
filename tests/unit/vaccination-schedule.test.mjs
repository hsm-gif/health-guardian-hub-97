// Vaccination record (É5 / 3.8): status of each dose of the national calendar.
import { loadTs, check, done } from "./load-ts.mjs";

const { addMonths, vaccinationStatus, vaccinationSummary } = await loadTs(
  "src/lib/vaccination-schedule.ts",
);

check("addMonths: simple", addMonths("2026-01-15", 2) === "2026-03-15");
check("addMonths: end of month clamped", addMonths("2026-01-31", 1) === "2026-02-28");
check("addMonths: across years", addMonths("2025-11-10", 18) === "2027-05-10");

const calendar = [
  { code: "birth_bcg", sort: 10, age_months: 0, vaccine: "BCG", repeat_months: null },
  { code: "m2_hexa", sort: 20, age_months: 2, vaccine: "Hexa", repeat_months: null },
  { code: "m4_hexa", sort: 30, age_months: 4, vaccine: "Hexa", repeat_months: null },
  { code: "m11_ror", sort: 40, age_months: 11, vaccine: "ROR", repeat_months: null },
  { code: "adult_dt", sort: 100, age_months: 216, vaccine: "dT", repeat_months: 120 },
];
const byCode = (rows) => Object.fromEntries(rows.map((r) => [r.dose.code, r]));

// Baby born 2026-06-10, seen on 2026-10-05.
const baby = byCode(
  vaccinationStatus(
    calendar,
    "2026-06-10",
    [
      { calendar_code: "birth_bcg", administered_on: "2026-06-11" },
      { calendar_code: null, administered_on: "2026-07-01" },
    ],
    "2026-10-05",
  ),
);
check(
  "given dose is done with its date",
  baby.birth_bcg.status === "done" && baby.birth_bcg.givenOn === "2026-06-11",
);
check(
  "missed 2-month dose is overdue",
  baby.m2_hexa.status === "overdue" && baby.m2_hexa.dueOn === "2026-08-10",
);
check("4-month dose within 7 days is due soon", baby.m4_hexa.status === "due_soon");
check("11-month dose is upcoming", baby.m11_ror.status === "upcoming");
check("dose outside the calendar does not count", baby.m2_hexa.givenOn === null);

// Adult born 1980: childhood doses not recorded, booster every 10 years.
const adult = byCode(
  vaccinationStatus(
    calendar,
    "1980-03-01",
    [{ calendar_code: "adult_dt", administered_on: "2020-04-01" }],
    "2026-10-05",
  ),
);
check("old childhood dose is not_recorded, not overdue", adult.m2_hexa.status === "not_recorded");
check(
  "booster: next due 10 years after the last",
  adult.adult_dt.dueOn === "2030-04-01" && adult.adult_dt.status === "upcoming",
);
const lateAdult = byCode(
  vaccinationStatus(
    calendar,
    "1980-03-01",
    [{ calendar_code: "adult_dt", administered_on: "2016-01-01" }],
    "2026-10-05",
  ),
);
check("booster older than 10 years is overdue", lateAdult.adult_dt.status === "overdue");

const s = vaccinationSummary(Object.values(baby));
check("summary counts", s.done === 1 && s.overdue === 1 && s.dueSoon === 1);

done();
