// Browser tab title in the reader's language (É10). The server renders the
// head() titles (read by search engines); once the page is hydrated in the
// saved language, the title follows it: public pages from this table, app
// pages from their menu label (AppShell). Pages showing a document of their
// own (article, guide, shop) keep their server title.
export const PUBLIC_TITLE_KEYS: Record<string, string> = {
  "/": "page_title_home",
  "/medecins": "dir_title",
  "/about": "landing_nav_about",
  "/pricing": "landing_nav_pricing",
  "/blog": "landing_nav_blog",
  "/faq": "landing_nav_faq",
  "/comment-ca-marche": "how_title",
  "/contact": "landing_nav_contact",
  "/demo": "landing_footer_link_demo",
  "/compare": "nav_compare",
  "/press": "landing_footer_link_press",
  "/aide": "landing_footer_link_help",
  "/aide/nouveautes": "help_whats_new_title",
  "/legal/privacy": "landing_footer_link_privacy",
  "/legal/terms": "landing_footer_link_terms",
  "/login": "landing_nav_login",
  "/signup": "patient_signup",
  "/supplier-signup": "ss_title",
  "/pharmacist-signup": "pharma_signup_title",
  "/forgot-password": "forgot_password",
  "/reset-password": "set_new_password",
  "/mfa-challenge": "mfa_title",
  "/account/frozen": "frozen_title",
  "/design": "design_title",
};

const BRAND = "MediLink";

/** "Tarifs — MediLink"; the home page reads "MediLink — <tagline>". */
export function pageTitle(pathname: string, t: (k: string) => string): string | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  const key = PUBLIC_TITLE_KEYS[path];
  if (!key) return null;
  return path === "/" ? `${BRAND} — ${t(key)}` : `${t(key)} — ${BRAND}`;
}

export const appPageTitle = (label: string) => `${label} — ${BRAND}`;
