// Public doctor directory (É5 / 3.1): spoken-language filter. Doctors type their
// languages freely ("Arabe", "Français", "Kabyle"…), so a language code is
// matched against the usual spellings in French, English and Arabic.

export const SPOKEN_LANGUAGES = ["ar", "fr", "en", "ber"] as const;
export type SpokenLanguage = (typeof SPOKEN_LANGUAGES)[number];

const SPELLINGS: Record<SpokenLanguage, string[]> = {
  ar: ["ar", "arabe", "arabic", "العربية", "عربية", "عربي", "darija", "derja", "الدارجة"],
  fr: ["fr", "francais", "french", "الفرنسية", "فرنسية", "فرنسي"],
  en: ["en", "anglais", "english", "الإنجليزية", "الانجليزية", "انجليزية"],
  ber: [
    "ber",
    "tamazight",
    "amazigh",
    "berbere",
    "kabyle",
    "chaoui",
    "chaouia",
    "mozabite",
    "targui",
    "tamasheq",
    "الأمازيغية",
    "امازيغية",
    "القبائلية",
  ],
};

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

export function speaksLanguage(
  tags: readonly string[] | null | undefined,
  code: SpokenLanguage,
): boolean {
  const wanted = SPELLINGS[code].map(norm);
  return (tags ?? []).some((tag) => wanted.includes(norm(tag)));
}
