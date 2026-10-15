// Received HTML mail, made safe to display (PLAN-V2 B.5): no scripts, forms,
// frames or styles sheets; remote images blocked until the reader allows them
// (they tell the sender the mail was opened); links open in a new tab. The
// result is shown in a sandboxed frame without scripts (MessageBody).
import DOMPurify from "isomorphic-dompurify";

const FORBID_TAGS = [
  "script",
  "style",
  "link",
  "meta",
  "base",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "iframe",
  "frame",
  "object",
  "embed",
  "svg",
  "math",
];

export function sanitizeMailHtml(
  html: string,
  opts: { remoteImages: boolean },
): { html: string; blockedImages: number } {
  let blockedImages = 0;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    const el = node as Element;
    if (el.tagName === "A") {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }
    if (el.tagName === "IMG") {
      const src = el.getAttribute("src") ?? "";
      if (/^https?:/i.test(src) && !opts.remoteImages) {
        el.removeAttribute("src");
        el.removeAttribute("srcset");
        el.setAttribute("alt", el.getAttribute("alt") ?? "");
        blockedImages++;
      }
    }
    // A CSS url() would load a remote resource too.
    const style = el.getAttribute?.("style");
    if (style && /url\s*\(|expression\s*\(|@import/i.test(style)) el.removeAttribute("style");
    if (el.hasAttribute?.("background")) el.removeAttribute("background");
  });
  try {
    const clean = String(
      DOMPurify.sanitize(html, {
        FORBID_TAGS,
        FORBID_ATTR: ["srcset", "formaction", "ping"],
        ALLOWED_URI_REGEXP: /^(https?:|mailto:|tel:|cid:|#)/i,
        WHOLE_DOCUMENT: false,
      }),
    );
    return { html: clean, blockedImages };
  } finally {
    DOMPurify.removeHook("afterSanitizeAttributes");
  }
}

/** Text of an HTML message, for quoting it in a reply or a forward. */
export function htmlToText(html: string): string {
  const marked = sanitizeMailHtml(html, { remoteImages: false }).html.replace(
    /<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/blockquote)\b[^>]*>/gi,
    (m) => `${m}\n`,
  );
  const doc = new DOMParser().parseFromString(marked, "text/html");
  return (doc.body.textContent ?? "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain-text quote of a message, for a reply. */
export function quoteText(text: string): string {
  return text
    .replace(/\s+$/, "")
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
}

/** Addresses typed in a field: "a@x.dz, b@y.dz; c@z.dz". */
export function splitAddresses(value: string): { valid: string[]; invalid: string[] } {
  const parts = value
    .split(/[,;\s]+/)
    .map((p) => p.trim().replace(/^<|>$/g, ""))
    .filter(Boolean);
  const ok = (a: string) => /^[^\s@<>()"]+@[^\s@<>()"]+\.[^\s@<>()"]+$/.test(a);
  return {
    valid: [...new Set(parts.filter(ok).map((a) => a.toLowerCase()))],
    invalid: parts.filter((p) => !ok(p)),
  };
}

/** "Re: " once, whatever the language of the original. */
export function replySubject(subject: string, prefix: string): string {
  const s = subject.replace(/^((re|tr|fwd?|رد)\s*:\s*)+/i, "").trim();
  return `${prefix} ${s}`.trim();
}
