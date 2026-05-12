// Haversine distance (km) between two lat/lng points
export function haversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type PricingRule = {
  service_type: string;
  base_fee: number;
  fee_per_km: number;
  fee_per_minute: number;
  emergency_multiplier: number;
  currency: string;
};

// Estimate trip duration: assume average 40 km/h in city
export function estimateMinutes(distanceKm: number): number {
  return Math.round((distanceKm / 40) * 60);
}

export function estimatePrice(
  rule: PricingRule | null | undefined,
  distanceKm: number,
  minutes: number,
): { total: number; currency: string } {
  if (!rule) return { total: 0, currency: "DZD" };
  const base = Number(rule.base_fee) || 0;
  const km = (Number(rule.fee_per_km) || 0) * distanceKm;
  const min = (Number(rule.fee_per_minute) || 0) * minutes;
  const mult = Number(rule.emergency_multiplier) || 1;
  return {
    total: Math.round((base + km + min) * mult),
    currency: rule.currency || "DZD",
  };
}

export function formatMoney(amount: number, currency: string): string {
  return `${amount.toLocaleString()} ${currency}`;
}
