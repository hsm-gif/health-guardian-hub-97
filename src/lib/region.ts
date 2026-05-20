// Region presets for DZ / MA / TN — currency, phone formatting, address layout.

export type RegionCode = "DZ" | "MA" | "TN" | "FR" | "ES";

export interface RegionPreset {
  code: RegionCode;
  name: string;
  currency: { code: string; symbol: string; position: "before" | "after" };
  phone: { countryCode: string; example: string; pattern: RegExp };
  address: { format: string };
  defaultLang: "fr" | "ar" | "en" | "es" | "ary" | "zgh";
}

export const REGIONS: Record<RegionCode, RegionPreset> = {
  DZ: {
    code: "DZ",
    name: "Algérie",
    currency: { code: "DZD", symbol: "DA", position: "after" },
    phone: {
      countryCode: "+213",
      example: "+213 5 55 12 34 56",
      pattern: /^(\+213|0)[567]\d{8}$/,
    },
    address: { format: "{street}\n{postalCode} {city}\n{country}" },
    defaultLang: "fr",
  },
  MA: {
    code: "MA",
    name: "Maroc",
    currency: { code: "MAD", symbol: "DH", position: "after" },
    phone: {
      countryCode: "+212",
      example: "+212 6 12 34 56 78",
      pattern: /^(\+212|0)[567]\d{8}$/,
    },
    address: { format: "{street}\n{postalCode} {city}\n{country}" },
    defaultLang: "fr",
  },
  TN: {
    code: "TN",
    name: "Tunisie",
    currency: { code: "TND", symbol: "DT", position: "after" },
    phone: {
      countryCode: "+216",
      example: "+216 22 123 456",
      pattern: /^(\+216)?\d{8}$/,
    },
    address: { format: "{street}\n{postalCode} {city}\n{country}" },
    defaultLang: "fr",
  },
  FR: {
    code: "FR",
    name: "France",
    currency: { code: "EUR", symbol: "€", position: "after" },
    phone: {
      countryCode: "+33",
      example: "+33 6 12 34 56 78",
      pattern: /^(\+33|0)[67]\d{8}$/,
    },
    address: { format: "{street}\n{postalCode} {city}\n{country}" },
    defaultLang: "fr",
  },
  ES: {
    code: "ES",
    name: "España",
    currency: { code: "EUR", symbol: "€", position: "after" },
    phone: {
      countryCode: "+34",
      example: "+34 612 34 56 78",
      pattern: /^(\+34)?[67]\d{8}$/,
    },
    address: { format: "{street}\n{postalCode} {city}\n{country}" },
    defaultLang: "es",
  },
};

export function formatRegionPrice(amount: number, region: RegionCode): string {
  const r = REGIONS[region];
  const v = amount.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return r.currency.position === "before"
    ? `${r.currency.symbol} ${v}`
    : `${v} ${r.currency.symbol}`;
}

export function detectRegionFromLang(
  lang: string,
): RegionCode {
  if (lang === "ar" || lang === "ary") return "DZ";
  if (lang === "zgh") return "MA";
  if (lang === "es") return "ES";
  return "FR";
}
