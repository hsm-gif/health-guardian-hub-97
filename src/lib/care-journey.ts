// Home page scenario of É10: a patient of the Far South sees a specialist in
// Algiers by teleconsultation and collects the prescription nearby. Distances
// are great-circle ("à vol d'oiseau") between wilaya seats, never road
// figures we could not source.
import { WILAYA_SEATS } from "./algeria-map.data";
import { haversineKm } from "./distance";

export type JourneyStop = { role: "patient" | "doctor" | "pharmacy"; wilaya: string };

export const JOURNEY: JourneyStop[] = [
  { role: "patient", wilaya: "11" }, // Tamanrasset
  { role: "doctor", wilaya: "16" }, // Alger
  { role: "pharmacy", wilaya: "11" }, // near the patient
];

export function seat(code: string) {
  const s = WILAYA_SEATS.find((w) => w.code === code);
  if (!s) throw new Error(`Wilaya inconnue : ${code}`);
  return s;
}

/** Great-circle distance between two wilaya seats, rounded to 10 km. */
export function seatDistanceKm(a: string, b: string): number {
  return Math.round(haversineKm(seat(a), seat(b)) / 10) * 10;
}

/** Round trip the patient no longer makes to see the specialist. */
export function avoidedTripKm(journey: JourneyStop[] = JOURNEY): number {
  const patient = journey.find((s) => s.role === "patient")!;
  const doctor = journey.find((s) => s.role === "doctor")!;
  return 2 * seatDistanceKm(patient.wilaya, doctor.wilaya);
}

/** Curved SVG path between two projected points, bowed to the side. */
export function arcPath(
  from: { x: number; y: number },
  to: { x: number; y: number },
  bend = 0.25,
): string {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // Control point on the perpendicular of the chord.
  const cx = mx - dy * bend;
  const cy = my + dx * bend;
  return `M${from.x} ${from.y}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${to.x} ${to.y}`;
}

/** Formats a distance for the page: "1 570 km", "1.570 كم", "1,570 km". */
export function formatKm(km: number, lang: string): string {
  const locale = lang === "ar" ? "ar-DZ" : lang === "en" ? "en-GB" : "fr-FR";
  return (
    new Intl.NumberFormat(locale, { style: "unit", unit: "kilometer" })
      .format(km)
      // Display fonts may lack the narrow no-break space of French grouping.
      .replace(/\u202f/g, "\u00a0")
  );
}
