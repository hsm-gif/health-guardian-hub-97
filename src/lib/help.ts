// Help centre — pure helpers shared by the server functions, the public pages
// and the contextual "?" panel (docs/PLAN-FINALISATION.md, step É2).
import type { Lang } from "@/lib/i18n";

export type HelpAudience = "all" | "patient" | "doctor" | "clinic" | "lab" | "supplier" | "admin";
export type HelpCategory = "guide" | "desktop" | "whats_new";

export const HELP_AUDIENCES: HelpAudience[] = [
  "all",
  "patient",
  "doctor",
  "clinic",
  "lab",
  "supplier",
  "admin",
];
export const HELP_CATEGORIES: HelpCategory[] = ["guide", "desktop", "whats_new"];

/** Slugs taken by static routes under /aide. */
export const RESERVED_HELP_SLUGS = ["nouveautes"];

export type HelpArticleText = {
  title_fr: string;
  title_ar: string | null;
  title_en: string | null;
  summary_fr: string | null;
  summary_ar: string | null;
  summary_en: string | null;
  body_fr?: string;
  body_ar?: string | null;
  body_en?: string | null;
};

export type HelpArticleSummary = HelpArticleText & {
  id: string;
  slug: string;
  audience: HelpAudience;
  category: HelpCategory;
  route: string | null;
  position: number;
  updated_at: string;
};

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidHelpSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !RESERVED_HELP_SLUGS.includes(slug);
}

/**
 * Localized text with a French fallback: French is the canonical content
 * language, Arabic and English are optional translations.
 */
export function localizedField(
  article: HelpArticleText,
  field: "title" | "summary" | "body",
  lang: Lang,
): string {
  const fr = (article[`${field}_fr` as keyof HelpArticleText] as string | null | undefined) ?? "";
  if (lang === "ar" || lang === "en") {
    const v = article[`${field}_${lang}` as keyof HelpArticleText] as string | null | undefined;
    if (v && v.trim()) return v;
  }
  return fr;
}

/** True when `route` documents `pathname`: same path, or a parent at a segment boundary. */
export function routeMatches(pathname: string, route: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  const r = route.replace(/\/+$/, "") || "/";
  if (r === "/") return path === "/";
  return path === r || path.startsWith(`${r}/`);
}

/** Article documenting the current page: the most specific matching route wins. */
export function pickContextArticle<T extends { route: string | null }>(
  articles: T[],
  pathname: string,
): T | null {
  let best: T | null = null;
  for (const a of articles) {
    if (!a.route || !routeMatches(pathname, a.route)) continue;
    if (!best || a.route.length > (best.route?.length ?? 0)) best = a;
  }
  return best;
}

/** Audiences relevant to a user's roles, most specific first. */
export function audiencesForRoles(roles: readonly string[]): HelpAudience[] {
  const out: HelpAudience[] = [];
  const add = (a: HelpAudience) => !out.includes(a) && out.push(a);
  if (roles.includes("platform_admin")) add("admin");
  if (roles.includes("clinic_admin") || roles.includes("assistant")) add("clinic");
  if (roles.includes("doctor") || roles.includes("clinic_admin")) add("doctor");
  if (roles.includes("lab_technician") || roles.includes("lab_biologist")) add("lab");
  if (roles.includes("supplier")) add("supplier");
  if (roles.includes("patient")) add("patient");
  add("all");
  return out;
}

/** Text for search: no HTML, no accents or Arabic diacritics, unified letter variants. */
export function normalizeForSearch(text: string): string {
  return text
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ـ/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word of the query appears in one of the article's languages. */
export function articleMatchesQuery(article: HelpArticleText, query: string): boolean {
  const words = normalizeForSearch(query).split(" ").filter(Boolean);
  if (!words.length) return true;
  const haystack = normalizeForSearch(
    [
      article.title_fr,
      article.title_ar,
      article.title_en,
      article.summary_fr,
      article.summary_ar,
      article.summary_en,
      article.body_fr,
      article.body_ar,
      article.body_en,
    ]
      .filter(Boolean)
      .join(" "),
  );
  return words.every((w) => haystack.includes(w));
}
