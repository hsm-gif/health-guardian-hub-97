// Search of the webmail (PLAN-V2 B.4): free text plus operators, in French,
// English or Arabic, turned into a JMAP filter (RFC 8621 §4.4.1).
//   de:karim  à:labo  objet:"bilan sanguin"  pj:oui  avant:2026-10-01
//   après:2026-09-01  non-lu:oui  suivi:oui
//   from: to: subject: has:attachment before: after: is:unread is:starred
//   من: إلى: موضوع: قبل: بعد:

export type JmapFilter = Record<string, unknown>;

const FIELD: Record<string, "from" | "to" | "subject" | "before" | "after"> = {
  de: "from",
  from: "from",
  من: "from",
  à: "to",
  a: "to",
  to: "to",
  إلى: "to",
  objet: "subject",
  subject: "subject",
  موضوع: "subject",
  avant: "before",
  before: "before",
  قبل: "before",
  après: "after",
  apres: "after",
  after: "after",
  بعد: "after",
};

const YES = new Set(["oui", "yes", "true", "1", "نعم"]);

/** Splits on spaces, keeping "quoted values" and op:"quoted values" together. */
export function tokenize(q: string): string[] {
  return [...q.matchAll(/(?:[^\s"]+:)?"[^"]*"|\S+/g)].map((m) => m[0]);
}

const unquote = (v: string) => v.replace(/^"(.*)"$/, "$1").trim();

/** A YYYY-MM-DD day as the JMAP UTCDate at its start; null when invalid. */
function day(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().replace(".000Z", "Z");
}

export function parseSearch(q: string | null | undefined): JmapFilter | null {
  const conditions: JmapFilter[] = [];
  const words: string[] = [];
  for (const token of tokenize((q ?? "").trim())) {
    const m = /^([^:\s]+):(.+)$/.exec(token);
    const op = m?.[1].toLowerCase();
    const value = m ? unquote(m[2]) : "";
    if (m && op && FIELD[op] && value) {
      const field = FIELD[op];
      if (field === "before" || field === "after") {
        const d = day(value);
        if (d) conditions.push({ [field]: d });
        else words.push(unquote(token));
      } else conditions.push({ [field]: value });
    } else if (m && (op === "pj" || (op === "has" && value === "attachment"))) {
      if (op === "has" || YES.has(value.toLowerCase())) conditions.push({ hasAttachment: true });
    } else if (m && (op === "non-lu" || (op === "is" && value === "unread"))) {
      if (op === "is" || YES.has(value.toLowerCase())) conditions.push({ notKeyword: "$seen" });
    } else if (m && (op === "suivi" || (op === "is" && value === "starred"))) {
      if (op === "is" || YES.has(value.toLowerCase())) conditions.push({ hasKeyword: "$flagged" });
    } else {
      const w = unquote(token);
      if (w) words.push(w);
    }
  }
  if (words.length) conditions.push({ text: words.join(" ") });
  if (!conditions.length) return null;
  return conditions.length === 1 ? conditions[0] : { operator: "AND", conditions };
}

/** Filter of a mailbox, narrowed by the search. */
export function mailboxFilter(mailboxId: string, q?: string | null): JmapFilter {
  const search = parseSearch(q);
  const inMailbox = { inMailbox: mailboxId };
  return search ? { operator: "AND", conditions: [inMailbox, search] } : inMailbox;
}
