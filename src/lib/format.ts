import type { Lang } from "./i18n";
import {
  parsePhoneNumberFromString,
  isValidPhoneNumber,
  type CountryCode,
} from "libphonenumber-js";

export function localeFor(lang: Lang): string {
  switch (lang) {
    case "ar":
      return "ar-DZ";
    case "en":
      return "en-GB";
    case "ber":
      return "fr-FR"; // No native Intl locale for Tamazight — fall back to French formatting
    case "fr":
    default:
      return "fr-FR";
  }
}

export function formatDate(d: string | Date | null | undefined, lang: Lang = "ar") {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(localeFor(lang), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function formatDateTime(
  d: string | Date | null | undefined,
  lang: Lang = "ar",
  timeZone?: string,
) {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(localeFor(lang), {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function formatTime(
  d: string | Date | null | undefined,
  lang: Lang = "ar",
  timeZone?: string,
) {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(localeFor(lang), {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

export function formatRelative(
  d: string | Date | null | undefined,
  lang: Lang = "fr",
) {
  if (!d) return "";
  const date = typeof d === "string" ? new Date(d) : d;
  if (isNaN(date.getTime())) return "";
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(localeFor(lang), { numeric: "auto" });
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 604800) return rtf.format(Math.round(diffSec / 86400), "day");
  if (abs < 2629800) return rtf.format(Math.round(diffSec / 604800), "week");
  if (abs < 31557600) return rtf.format(Math.round(diffSec / 2629800), "month");
  return rtf.format(Math.round(diffSec / 31557600), "year");
}

export function formatCurrency(
  amount: number | null | undefined,
  currency = "DZD",
  lang: Lang = "fr",
) {
  if (amount === null || amount === undefined || isNaN(amount)) return "";
  try {
    return new Intl.NumberFormat(localeFor(lang), {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export function formatNumber(n: number | null | undefined, lang: Lang = "fr") {
  if (n === null || n === undefined || isNaN(n)) return "";
  return new Intl.NumberFormat(localeFor(lang)).format(n);
}

export function formatPhone(
  phone: string | null | undefined,
  defaultCountry: CountryCode = "DZ",
): string {
  if (!phone) return "";
  try {
    const parsed = parsePhoneNumberFromString(phone, defaultCountry);
    return parsed?.formatInternational() ?? phone;
  } catch {
    return phone;
  }
}

export function validatePhone(
  phone: string | null | undefined,
  defaultCountry: CountryCode = "DZ",
): boolean {
  if (!phone) return false;
  try {
    return isValidPhoneNumber(phone, defaultCountry);
  } catch {
    return false;
  }
}

export function calcAge(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (isNaN(d.getTime())) return null;
  const diff = Date.now() - d.getTime();
  return Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
}

export function userTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC";
  } catch {
    return "UTC";
  }
}
