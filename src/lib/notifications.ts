// In-app notifications in the reader's language (É10). A sender stores a
// translation key and its parameters (migration 20261016090000); the reader
// renders them with its own dictionary. title/body keep a French text for
// older rows and other readers.
import { formatDate, formatDateTime } from "./format";
import type { Lang } from "./i18n";

/**
 * A value is shown as is, translated ({ $t: key, params }), picked in the
 * reader's language ({ $lang: { fr, ar, en } }, e.g. a vaccine name stored in
 * three languages) or, for an ISO date, formatted.
 */
export type NotificationParam =
  | string
  | number
  | { $t: string; params?: NotificationParams }
  | { $lang: Partial<Record<Lang, string>> };
export type NotificationParams = Record<string, NotificationParam>;

type Lookup = (key: string) => string | undefined;

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function renderValue(v: NotificationParam, lookup: Lookup, lang: Lang): string {
  if (typeof v === "number") return String(v);
  if (typeof v === "object" && v && "$lang" in v) return v.$lang[lang] ?? v.$lang.fr ?? "";
  if (typeof v === "object" && v && "$t" in v) {
    const template = lookup(v.$t);
    // Unknown key (e.g. a status code without label): show the code itself.
    if (template === undefined) return v.$t.replace(/^st_/, "");
    return renderTemplate(template, v.params ?? {}, lookup, lang);
  }
  if (ISO_DATETIME.test(v)) return formatDateTime(v, lang);
  if (ISO_DATE.test(v)) return formatDate(v, lang);
  return v;
}

export function renderTemplate(
  template: string,
  params: NotificationParams,
  lookup: Lookup,
  lang: Lang,
): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) =>
    k in params ? renderValue(params[k], lookup, lang) : m,
  );
}

export type NotificationInput = {
  userId: string;
  kind: string;
  titleKey: string;
  /** Translated body; or `body` for a free text typed by a person. */
  bodyKey?: string;
  body?: string | null;
  params?: NotificationParams;
  link?: string | null;
};

/** Row for public.notifications, with the French text as fallback. */
export function notificationRow(input: NotificationInput, fr: Record<string, string>) {
  const lookup: Lookup = (k) => fr[k];
  const params = input.params ?? {};
  const text = (key: string) => renderTemplate(fr[key] ?? key, params, lookup, "fr");
  return {
    user_id: input.userId,
    kind: input.kind,
    title: text(input.titleKey),
    body: input.bodyKey ? text(input.bodyKey) : (input.body ?? null),
    title_key: input.titleKey,
    body_key: input.bodyKey ?? null,
    params,
    link: input.link ?? null,
  };
}

export type StoredNotification = {
  title: string;
  body: string | null;
  title_key?: string | null;
  body_key?: string | null;
  params?: unknown;
};

/** Title and body in the reader's language; older rows keep their French text. */
export function renderNotification(
  n: StoredNotification,
  lookup: Lookup,
  lang: Lang,
): { title: string; body: string | null } {
  const params = (n.params && typeof n.params === "object" ? n.params : {}) as NotificationParams;
  const pick = (key: string | null | undefined, fallback: string | null) => {
    const template = key ? lookup(key) : undefined;
    return template === undefined ? fallback : renderTemplate(template, params, lookup, lang);
  };
  return { title: pick(n.title_key, n.title) ?? n.title, body: pick(n.body_key, n.body) };
}
