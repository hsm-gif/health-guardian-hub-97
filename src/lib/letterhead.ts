// Letterhead of printed documents (demande du porteur du projet, 16 oct.
// 2026): designed by a clinic for its prescriptions, by a laboratory for its
// documents, by a pharmacist for the pharmacy's (migration
// 20261016120000_document_letterheads.sql). Pure HTML builders shared by the
// print and by the live preview of the editor, so both are identical.
import { escapeHtml } from "./html-escape";

export type LetterheadKind = "prescription" | "lab" | "pharmacy";
export type LetterheadAccent = "ink" | "lapis" | "emerald" | "terracotta";
export type LogoPosition = "start" | "center" | "end";

export type Letterhead = {
  org_name?: string | null;
  subtitle?: string | null;
  logo_url?: string | null;
  logo_position?: LogoPosition | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  registration?: string | null;
  header_text?: string | null;
  footer_text?: string | null;
  accent?: LetterheadAccent | null;
};

type LetterheadRow = Omit<Letterhead, "logo_position" | "accent"> & {
  logo_position?: string | null;
  accent?: string | null;
};

/**
 * A document_letterheads row (text columns in the database) as a Letterhead:
 * a logo position or an accent the builders do not know is dropped.
 */
export function letterheadFromRow(row: LetterheadRow | null | undefined): Letterhead | null {
  if (!row) return null;
  const { logo_position, accent, ...rest } = row;
  return {
    ...rest,
    logo_position: (["start", "center", "end"] as const).find((p) => p === logo_position) ?? null,
    accent: (Object.keys(ACCENTS) as LetterheadAccent[]).find((a) => a === accent) ?? null,
  };
}

/** Print-safe colours, each at 4.5:1 or more on white (tests/unit/letterhead.test.mjs). */
export const ACCENTS: Record<LetterheadAccent, string> = {
  ink: "#1f2328",
  lapis: "#1d4e89",
  emerald: "#0b6b4e",
  terracotta: "#9c3d1f",
};

export const LETTERHEAD_LIMITS = {
  org_name: 160,
  subtitle: 200,
  address: 300,
  phone: 60,
  email: 160,
  website: 200,
  registration: 160,
  header_text: 600,
  footer_text: 600,
} as const;

/** The MediLink mark in black, when the organisation has no logo of its own. */
export const BRAND_MARK_SVG = `<svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true"><rect x="8" y="8" width="32" height="32" rx="4" fill="#111"/><rect x="8" y="8" width="32" height="32" rx="4" fill="#111" transform="rotate(45 24 24)"/><path d="M16.5 30.5 V18 L24 25.5 L31.5 18 V30.5" stroke="#fff" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="10" r="1.7" fill="#fff"/></svg>`;

/** Only http(s) images: a logo URL can never become a script or a data URI. */
export function safeLogoUrl(url: string | null | undefined): string | null {
  return url && /^https?:\/\/[^\s"'<>]+$/.test(url) ? url : null;
}

export function accentColor(lh: Letterhead | null | undefined): string {
  return ACCENTS[lh?.accent ?? "ink"] ?? ACCENTS.ink;
}

// Each typed line is isolated: a Latin address keeps its order on an Arabic page.
const lines = (text: string | null | undefined) =>
  escapeHtml(text ?? "")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => `<bdi>${l}</bdi>`)
    .join("<br />");

export const LETTERHEAD_CSS = `
.lh { display: flex; align-items: center; gap: 5mm; padding-bottom: 3mm; border-bottom: 0.6mm solid var(--accent); }
.lh-center { flex-direction: column; text-align: center; }
.lh-end { flex-direction: row-reverse; }
.lh-logo { max-height: 22mm; max-width: 45mm; object-fit: contain; }
.lh-id { flex: 1; }
.lh-center .lh-id { flex: none; }
.lh-name { font-size: 15pt; font-weight: 700; color: var(--accent); }
.lh-sub { font-size: 9.5pt; color: #444; margin-top: 0.5mm; }
.lh-extra { font-size: 10pt; margin-top: 1.5mm; }
.lh-contact { font-size: 8.5pt; color: #333; text-align: end; line-height: 1.45; }
.lh-center .lh-contact { text-align: center; }
.lh-note { font-size: 8.5pt; color: #444; text-align: center; margin-top: 2mm; }
.lh-foot { margin-top: 8mm; padding-top: 2mm; border-top: 0.3mm solid #bbb; font-size: 8pt; color: #444; text-align: center; }
h2 { color: var(--accent); }
`;

/**
 * Header block. `extra` is trusted HTML built by the caller (e.g. the
 * doctor's name under the clinic's); everything from the letterhead is escaped.
 */
export function letterheadHeader(lh: Letterhead | null | undefined, extra = ""): string {
  const l = lh ?? {};
  const logo = safeLogoUrl(l.logo_url);
  const position = l.logo_position ?? "start";
  const contact = [
    l.address ? lines(l.address) : "",
    l.phone ? `<span class="ltr">${escapeHtml(l.phone)}</span>` : "",
    l.email ? `<span class="ltr">${escapeHtml(l.email)}</span>` : "",
    l.website ? `<span class="ltr">${escapeHtml(l.website)}</span>` : "",
    l.registration ? `<bdi>${escapeHtml(l.registration)}</bdi>` : "",
  ].filter(Boolean);
  return `<header class="lh lh-${position}">
${logo ? `<img class="lh-logo" src="${escapeHtml(logo)}" alt="" />` : BRAND_MARK_SVG}
<div class="lh-id">${l.org_name ? `<div class="lh-name"><bdi>${escapeHtml(l.org_name)}</bdi></div>` : ""}${l.subtitle ? `<div class="lh-sub"><bdi>${escapeHtml(l.subtitle)}</bdi></div>` : ""}${extra ? `<div class="lh-extra">${extra}</div>` : ""}</div>
${contact.length ? `<div class="lh-contact">${contact.join("<br />")}</div>` : ""}
</header>${l.header_text ? `<div class="lh-note">${lines(l.header_text)}</div>` : ""}`;
}

export function letterheadFooter(lh: Letterhead | null | undefined): string {
  return lh?.footer_text ? `<footer class="lh-foot">${lines(lh.footer_text)}</footer>` : "";
}

/** CSS of a document that carries a letterhead (accent colour as a variable). */
export function letterheadCss(lh: Letterhead | null | undefined): string {
  return `:root { --accent: ${accentColor(lh)}; }${LETTERHEAD_CSS}`;
}

/** Trims every text and turns empty strings into null, before saving. */
export function cleanLetterhead<T extends Letterhead>(lh: T): T {
  const out: Record<string, unknown> = { ...lh };
  for (const k of Object.keys(LETTERHEAD_LIMITS) as (keyof typeof LETTERHEAD_LIMITS)[]) {
    const v = typeof out[k] === "string" ? (out[k] as string).trim() : out[k];
    out[k] = v ? String(v).slice(0, LETTERHEAD_LIMITS[k]) : null;
  }
  out.logo_url = safeLogoUrl(lh.logo_url);
  return out as T;
}
