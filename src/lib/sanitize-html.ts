import DOMPurify from "isomorphic-dompurify";

// Allow-list for rich blog content (TipTap output). Shared by the write path
// (upsertPost) and the read path (blog post page) as defence in depth.
const SANITIZE_OPTS = {
  ALLOWED_TAGS: [
    "p",
    "br",
    "strong",
    "em",
    "u",
    "s",
    "blockquote",
    "code",
    "pre",
    "ul",
    "ol",
    "li",
    "h1",
    "h2",
    "h3",
    "h4",
    "a",
    "img",
    "figure",
    "figcaption",
    "hr",
    "iframe",
    "div",
    "span",
  ],
  ALLOWED_ATTR: [
    "href",
    "target",
    "rel",
    "src",
    "alt",
    "title",
    "class",
    "loading",
    "data-author-card",
    "data-clinic-slug",
    "data-doctor-id",
    "allow",
    "allowfullscreen",
    "frameborder",
    "width",
    "height",
  ],
  ALLOWED_URI_REGEXP: /^(https?:|mailto:|tel:|\/|#)/i,
  ADD_TAGS: ["iframe"],
};

export function sanitizeHtml(input: string): string {
  return String(DOMPurify.sanitize(input, SANITIZE_OPTS as any));
}
