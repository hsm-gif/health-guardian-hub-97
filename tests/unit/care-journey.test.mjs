// Home page map (É10): projected wilaya seats and the distances shown.
import { check, done, loadTs } from "./load-ts.mjs";

const map = await loadTs("src/lib/algeria-map.data.ts");
const j = await loadTs("src/lib/care-journey.ts", ["./algeria-map.data", "./distance"]);

check(
  "69 wilaya seats",
  map.WILAYA_SEATS.length === 69 && new Set(map.WILAYA_SEATS.map((s) => s.code)).size === 69,
);
const inside = map.WILAYA_SEATS.every(
  (s) =>
    s.x >= 0 && s.x <= map.ALGERIA_VIEWBOX.width && s.y >= 0 && s.y <= map.ALGERIA_VIEWBOX.height,
);
check("every seat inside the map", inside);
check(
  "outline is a light SVG path (< 4 KB)",
  map.ALGERIA_OUTLINE.startsWith("M") && map.ALGERIA_OUTLINE.length < 4096,
);
const alger = j.seat("16");
const tam = j.seat("11");
check("Alger is north of Tamanrasset on the map", alger.y < tam.y);
check(
  "Alger near 36.7°N 3.1°E",
  Math.abs(alger.lat - 36.75) < 0.2 && Math.abs(alger.lng - 3.06) < 0.3,
);
const d = j.seatDistanceKm("11", "16");
// Great-circle Tamanrasset–Alger is about 1 500 km.
check(`Tamanrasset–Alger à vol d'oiseau : ${d} km`, d > 1400 && d < 1650);
check("round trip avoided = 2 × distance", j.avoidedTripKm() === 2 * d);
check("arc path", /^M[\d.]+ [\d.]+Q[\d.-]+ [\d.-]+ [\d.]+ [\d.]+$/.test(j.arcPath(tam, alger)));
check("French grouping, no narrow space", j.formatKm(3060, "fr") === "3\u00a0060\u00a0km");
check("Arabic unit", j.formatKm(3060, "ar").includes("كم"));

done();
