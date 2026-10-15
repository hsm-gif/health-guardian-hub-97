// Patient timeline (É8).
import { check, done, loadTs } from "./load-ts.mjs";

const { timelineEvents, groupByYear } = await loadTs("src/lib/patient-timeline.ts");
const ev = timelineEvents({
  visits: [
    {
      id: "v1",
      visit_date: "2026-03-10",
      diagnosis: "HTA",
      symptoms: "céphalées",
      confidential_note: "SECRET",
    },
  ],
  prescriptions: [
    {
      id: "p1",
      created_at: "2026-03-10T10:00:00Z",
      medication: "Amlodipine",
      dosage: "5 mg",
      revoked_at: "2026-04-01",
    },
  ],
  vaccinations: [{ id: "x1", administered_on: "2025-11-02", vaccine: "Grippe", lot_number: "L12" }],
  history: [
    {
      id: "h1",
      occurred_at: null,
      created_at: "2024-06-01T00:00:00Z",
      type: "chronic",
      description: "Asthme",
    },
  ],
  labs: [
    {
      id: "l1",
      collected_at: "2026-03-12T08:00:00Z",
      test_type: "Glycémie",
      status: "collected",
      validated_at: null,
    },
  ],
  imaging: [
    { id: "i1", study_date: null, created_at: "bad date", modality: "CT", description: null },
  ],
});
check("most recent first", ev[0].id === "l1" && ev[ev.length - 1].id === "h1");
check("invalid dates dropped", !ev.some((e) => e.id === "i1"));
check(
  "history uses creation date when undated",
  ev.find((e) => e.id === "h1").date.startsWith("2024"),
);
check("revoked prescription flagged", ev.find((e) => e.id === "p1").flag === "revoked");
check("unvalidated lab flagged pending", ev.find((e) => e.id === "l1").flag === "pending");
check("confidential note never included", !JSON.stringify(ev).includes("SECRET"));
check("each event opens its tab", ev.find((e) => e.id === "x1").tab === "vaccinations");
const years = groupByYear(ev);
check("grouped by year, most recent first", years.map((y) => y.year).join() === "2026,2025,2024");
check("year 2026 holds 3 events", years[0].events.length === 3);

done();
