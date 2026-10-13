// Algerian administrative divisions — 69 wilayas.
// 01–48: historic wilayas; 49–58: created in 2019 (loi 19-12);
// 59–69: created by the 2026 territorial reorganisation (presidential decree
// published in Journal officiel n°40, 2026). Numbers follow the published decree.
// Keep in sync with supabase/migrations/*_wilayas_referential.sql.

export type Wilaya = {
  /** Two-digit administrative code, e.g. "16" */
  code: string;
  name: string;
  nameAr: string;
  /** Code of the wilaya it was carved out of (for 49–69), informational. */
  parent?: string;
};

export const WILAYAS: readonly Wilaya[] = [
  { code: "01", name: "Adrar", nameAr: "أدرار" },
  { code: "02", name: "Chlef", nameAr: "الشلف" },
  { code: "03", name: "Laghouat", nameAr: "الأغواط" },
  { code: "04", name: "Oum El Bouaghi", nameAr: "أم البواقي" },
  { code: "05", name: "Batna", nameAr: "باتنة" },
  { code: "06", name: "Béjaïa", nameAr: "بجاية" },
  { code: "07", name: "Biskra", nameAr: "بسكرة" },
  { code: "08", name: "Béchar", nameAr: "بشار" },
  { code: "09", name: "Blida", nameAr: "البليدة" },
  { code: "10", name: "Bouira", nameAr: "البويرة" },
  { code: "11", name: "Tamanrasset", nameAr: "تمنراست" },
  { code: "12", name: "Tébessa", nameAr: "تبسة" },
  { code: "13", name: "Tlemcen", nameAr: "تلمسان" },
  { code: "14", name: "Tiaret", nameAr: "تيارت" },
  { code: "15", name: "Tizi Ouzou", nameAr: "تيزي وزو" },
  { code: "16", name: "Alger", nameAr: "الجزائر" },
  { code: "17", name: "Djelfa", nameAr: "الجلفة" },
  { code: "18", name: "Jijel", nameAr: "جيجل" },
  { code: "19", name: "Sétif", nameAr: "سطيف" },
  { code: "20", name: "Saïda", nameAr: "سعيدة" },
  { code: "21", name: "Skikda", nameAr: "سكيكدة" },
  { code: "22", name: "Sidi Bel Abbès", nameAr: "سيدي بلعباس" },
  { code: "23", name: "Annaba", nameAr: "عنابة" },
  { code: "24", name: "Guelma", nameAr: "قالمة" },
  { code: "25", name: "Constantine", nameAr: "قسنطينة" },
  { code: "26", name: "Médéa", nameAr: "المدية" },
  { code: "27", name: "Mostaganem", nameAr: "مستغانم" },
  { code: "28", name: "M'Sila", nameAr: "المسيلة" },
  { code: "29", name: "Mascara", nameAr: "معسكر" },
  { code: "30", name: "Ouargla", nameAr: "ورقلة" },
  { code: "31", name: "Oran", nameAr: "وهران" },
  { code: "32", name: "El Bayadh", nameAr: "البيض" },
  { code: "33", name: "Illizi", nameAr: "إليزي" },
  { code: "34", name: "Bordj Bou Arréridj", nameAr: "برج بوعريريج" },
  { code: "35", name: "Boumerdès", nameAr: "بومرداس" },
  { code: "36", name: "El Tarf", nameAr: "الطارف" },
  { code: "37", name: "Tindouf", nameAr: "تندوف" },
  { code: "38", name: "Tissemsilt", nameAr: "تيسمسيلت" },
  { code: "39", name: "El Oued", nameAr: "الوادي" },
  { code: "40", name: "Khenchela", nameAr: "خنشلة" },
  { code: "41", name: "Souk Ahras", nameAr: "سوق أهراس" },
  { code: "42", name: "Tipaza", nameAr: "تيبازة" },
  { code: "43", name: "Mila", nameAr: "ميلة" },
  { code: "44", name: "Aïn Defla", nameAr: "عين الدفلى" },
  { code: "45", name: "Naâma", nameAr: "النعامة" },
  { code: "46", name: "Aïn Témouchent", nameAr: "عين تموشنت" },
  { code: "47", name: "Ghardaïa", nameAr: "غرداية" },
  { code: "48", name: "Relizane", nameAr: "غليزان" },
  { code: "49", name: "Timimoun", nameAr: "تيميمون", parent: "01" },
  { code: "50", name: "Bordj Badji Mokhtar", nameAr: "برج باجي مختار", parent: "01" },
  { code: "51", name: "Ouled Djellal", nameAr: "أولاد جلال", parent: "07" },
  { code: "52", name: "Béni Abbès", nameAr: "بني عباس", parent: "08" },
  { code: "53", name: "In Salah", nameAr: "عين صالح", parent: "11" },
  { code: "54", name: "In Guezzam", nameAr: "عين قزام", parent: "11" },
  { code: "55", name: "Touggourt", nameAr: "تقرت", parent: "30" },
  { code: "56", name: "Djanet", nameAr: "جانت", parent: "33" },
  { code: "57", name: "El M'Ghair", nameAr: "المغير", parent: "39" },
  { code: "58", name: "El Meniaa", nameAr: "المنيعة", parent: "47" },
  { code: "59", name: "Aflou", nameAr: "أفلو", parent: "03" },
  { code: "60", name: "Barika", nameAr: "بريكة", parent: "05" },
  { code: "61", name: "El Kantara", nameAr: "القنطرة", parent: "07" },
  { code: "62", name: "Bir El Ater", nameAr: "بئر العاتر", parent: "12" },
  { code: "63", name: "El Aricha", nameAr: "العريشة", parent: "13" },
  { code: "64", name: "Ksar Chellala", nameAr: "قصر الشلالة", parent: "14" },
  { code: "65", name: "Aïn Oussara", nameAr: "عين وسارة", parent: "17" },
  { code: "66", name: "Messaad", nameAr: "مسعد", parent: "17" },
  { code: "67", name: "Ksar El Boukhari", nameAr: "قصر البخاري", parent: "26" },
  { code: "68", name: "Bou Saâda", nameAr: "بوسعادة", parent: "28" },
  { code: "69", name: "El Abiodh Sidi Cheikh", nameAr: "الأبيض سيدي الشيخ", parent: "32" },
];

const BY_CODE = new Map(WILAYAS.map((w) => [w.code, w]));

export function getWilaya(code: string | null | undefined): Wilaya | undefined {
  if (!code) return undefined;
  return BY_CODE.get(code.padStart(2, "0"));
}

/** "16 — Alger" / "16 — الجزائر" */
export function formatWilaya(code: string | null | undefined, lang: string): string {
  const w = getWilaya(code);
  if (!w) return code ?? "";
  return `${w.code} — ${lang === "ar" ? w.nameAr : w.name}`;
}

/**
 * Best-effort match of a free-text value (legacy `city`/`wilaya` columns)
 * against the referential: accepts a code ("16", "6") or a name in FR/AR,
 * accent- and case-insensitive.
 */
export function matchWilaya(value: string | null | undefined): Wilaya | undefined {
  if (!value) return undefined;
  const v = value.trim();
  if (/^\d{1,2}$/.test(v)) return getWilaya(v);
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/['’\s-]/g, "")
      .toLowerCase();
  const n = norm(v);
  return WILAYAS.find((w) => norm(w.name) === n || w.nameAr === v);
}
