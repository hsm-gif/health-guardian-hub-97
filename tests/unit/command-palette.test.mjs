// Search palette (É7 / 4.5): entries from the role's menu, shortcut, patient query.
import { loadTs, check, done } from "./load-ts.mjs";

const { paletteEntries, isPaletteShortcut, patientSearchPattern } = await loadTs(
  "src/lib/command-palette.ts",
);
const { getNavSections } = await loadTs("src/lib/navigation.ts", ["lucide-react"]);

const sections = [
  {
    id: "a",
    label: "s1",
    items: [
      { to: "/patient", label: "home" },
      { to: "/patient", label: "book", search: { tab: "book" } },
    ],
  },
  {
    id: "b",
    label: "s2",
    items: [
      { to: "/patient", label: "home again" },
      { to: "/messages", label: "msg" },
    ],
  },
];
const e = paletteEntries(sections);
check(
  "duplicates removed, tabs kept",
  e.map((x) => x.key).join() === "/patient,/patient?tab=book,/messages",
);
check("section kept for grouping", e[2].section === "s2");

const doctor = paletteEntries(getNavSections(["doctor"])).map((x) => x.to);
const patient = paletteEntries(getNavSections(["patient"])).map((x) => x.to);
check("doctor palette offers the patient list", doctor.includes("/patients"));
check("patient palette never offers the patient list", !patient.includes("/patients"));
check("patient palette offers the vaccination record", patient.includes("/patient/vaccinations"));
check(
  "no platform administration for a doctor",
  !doctor.includes("/admin") && !doctor.includes("/admin/doctors"),
);

check("Ctrl+K", isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: false }));
check(
  "⌘K (caps lock)",
  isPaletteShortcut({ key: "K", ctrlKey: false, metaKey: true, altKey: false }),
);
check(
  "K alone ignored",
  !isPaletteShortcut({ key: "k", ctrlKey: false, metaKey: false, altKey: false }),
);
check(
  "AltGr+K ignored",
  !isPaletteShortcut({ key: "k", ctrlKey: true, metaKey: false, altKey: true }),
);

check("one letter: no search", patientSearchPattern(" a ") === null);
check("pattern", patientSearchPattern("Ben") === "%Ben%");
check("wildcards escaped", patientSearchPattern("50%_x") === String.raw`%50\%\_x%`);

done();
