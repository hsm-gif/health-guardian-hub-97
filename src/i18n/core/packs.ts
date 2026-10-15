// One dictionary per language ("pack"), built from the base dictionaries and
// the area modules (É10). The browser downloads only the pack of the language
// in use: Arabic in the entry (server rendering and hydration are in Arabic),
// the others on demand (vite plugin scripts/vite-i18n-packs.mjs).
//
// Fallback, as before the split: English and Tamazight fall back to French
// when a key is missing or empty; Arabic has no fallback.
import { DICT_MODULES } from "../index";
import { BASE } from "./base";

export type PackLang = "ar" | "fr" | "en" | "ber";
export const PACK_LANGS: PackLang[] = ["ar", "fr", "en", "ber"];
type Dict = Record<string, string>;

export function buildDicts(): Record<PackLang, Dict> {
  const d: Record<PackLang, Dict> = {
    ar: { ...BASE.ar },
    fr: { ...BASE.fr },
    en: { ...BASE.en },
    ber: { ...BASE.ber },
  };
  for (const m of DICT_MODULES) {
    Object.assign(d.fr, m.fr);
    Object.assign(d.ar, m.ar);
    Object.assign(d.en, m.en);
    if (m.ber) Object.assign(d.ber, m.ber);
  }
  return d;
}

const nonEmpty = (d: Dict) => Object.fromEntries(Object.entries(d).filter(([, v]) => v));

export function buildPack(lang: PackLang, dicts = buildDicts()): Dict {
  if (lang === "en" || lang === "ber") return { ...nonEmpty(dicts.fr), ...nonEmpty(dicts[lang]) };
  return nonEmpty(dicts[lang]);
}
