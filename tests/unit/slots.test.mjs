// Free appointment slots (É5 / 3.2): Algerian local time, availability windows,
// busy periods, lead time and the default hours.
import { loadTs, check, done } from "./load-ts.mjs";

const { computeFreeSlots, localDate, DEFAULT_AVAILABILITY } = await loadTs("src/lib/slots.ts");

// Sunday 18 Oct 2026, 07:00 local (06:00 UTC).
const now = new Date("2026-10-18T06:00:00Z");
const sundayMorning = [{ weekday: 0, start_time: "09:00", end_time: "10:30", slot_minutes: 30 }];

const base = computeFreeSlots({ availability: sundayMorning, busy: [], from: now, days: 1, now });
check("slots: 09:00 local is 08:00 UTC (UTC+1, no DST)", base[0] === "2026-10-18T08:00:00.000Z");
check("slots: window 09:00-10:30 gives 3 slots of 30 min", base.length === 3);

const busy = computeFreeSlots({
  availability: sundayMorning,
  busy: [{ starts_at: "2026-10-18T08:30:00Z", ends_at: "2026-10-18T09:00:00Z" }],
  from: now,
  days: 1,
  now,
});
check(
  "slots: a booked slot is removed",
  busy.join() === "2026-10-18T08:00:00.000Z,2026-10-18T09:00:00.000Z",
);

const overlap = computeFreeSlots({
  availability: sundayMorning,
  busy: [{ starts_at: "2026-10-18T08:15:00Z", ends_at: "2026-10-18T08:45:00Z" }],
  from: now,
  days: 1,
  now,
});
check(
  "slots: a partial overlap blocks both touched slots",
  overlap.join() === "2026-10-18T09:00:00.000Z",
);

const lead = computeFreeSlots({
  availability: sundayMorning,
  busy: [],
  from: now,
  days: 1,
  now: new Date("2026-10-18T07:45:00Z"),
});
check(
  "slots: no slot within the lead time (1 h by default)",
  lead[0] === "2026-10-18T09:00:00.000Z",
);

const long = computeFreeSlots({
  availability: sundayMorning,
  busy: [],
  from: now,
  days: 1,
  now,
  durationMinutes: 60,
});
check(
  "slots: a 60-min reason only starts where 60 min fit",
  long.join() === "2026-10-18T08:00:00.000Z,2026-10-18T08:30:00.000Z",
);

const week = computeFreeSlots({
  availability: DEFAULT_AVAILABILITY,
  busy: [],
  from: now,
  days: 7,
  now,
});
check(
  "slots: default hours skip Friday",
  !week.some((s) => new Date(new Date(s).getTime() + 3600_000).getUTCDay() === 5),
);
check(
  "slots: default hours keep the former times (09:00 … 17:00)",
  week.filter((s) => localDate(new Date(s)) === "2026-10-18").length === 13,
);

check(
  "slots: local date across UTC midnight",
  localDate(new Date("2026-10-18T23:30:00Z")) === "2026-10-19",
);
check(
  "slots: nothing when the doctor has no window that day",
  computeFreeSlots({
    availability: [{ weekday: 3, start_time: "09:00", end_time: "12:00", slot_minutes: 30 }],
    busy: [],
    from: now,
    days: 1,
    now,
  }).length === 0,
);

// Directory language filter: free-text tags typed by doctors.
const { speaksLanguage } = await loadTs("src/lib/directory.ts");
check(
  "directory: 'Français' and 'francais' both match fr",
  speaksLanguage(["Français"], "fr") && speaksLanguage(["francais"], "fr"),
);
check(
  "directory: Arabic script and darija match ar",
  speaksLanguage(["العربية"], "ar") && speaksLanguage(["Darija"], "ar"),
);
check("directory: Kabyle counts as Tamazight", speaksLanguage(["Kabyle"], "ber"));
check(
  "directory: no false match",
  !speaksLanguage(["Anglais"], "fr") && !speaksLanguage([], "ar") && !speaksLanguage(null, "en"),
);

done();
