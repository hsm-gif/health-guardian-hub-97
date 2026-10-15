// SMS texts in the recipient's language (É10), from src/i18n/sms.ts. Server
// only: the three packs are bundled with the server code, not the browser.
import ar from "virtual:i18n-pack/ar";
import en from "virtual:i18n-pack/en";
import fr from "virtual:i18n-pack/fr";
import type { SmsLang } from "./send";

const PACKS: Record<SmsLang, Record<string, string>> = { fr, ar, en };
const LOCALES: Record<SmsLang, string> = { fr: "fr-FR", ar: "ar-DZ", en: "en-GB" };

export function smsText(lang: SmsLang, key: string, params: Record<string, string | number> = {}) {
  const template = PACKS[lang][key] ?? PACKS.fr[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
}

/** "mardi 20 octobre à 09:30", Algiers time, in the SMS language. */
export function smsDate(iso: string, lang: SmsLang): string {
  return new Date(iso).toLocaleString(LOCALES[lang], {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Algiers",
  });
}
