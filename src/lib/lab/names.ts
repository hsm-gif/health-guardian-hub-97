import type { Lang } from "@/lib/i18n";

/** Name of a catalogue test in the reader's language, French when missing. */
export function testName(
  t: { name_fr: string; name_ar?: string | null; name_en?: string | null },
  lang: Lang,
): string {
  if (lang === "ar" && t.name_ar) return t.name_ar;
  if (lang === "en" && t.name_en) return t.name_en;
  return t.name_fr;
}
