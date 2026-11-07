import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { SITE_BASE_URL } from "@/lib/seo-jsonld";

const BASE_URL = SITE_BASE_URL;

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const Route = createFileRoute("/rss.xml")({
  server: {
    handlers: {
      GET: async () => {
        const { data: posts } = await supabaseAdmin
          .from("blog_posts")
          .select("slug, title, excerpt, published_at")
          .eq("status", "published")
          .order("published_at", { ascending: false, nullsFirst: false })
          .limit(50);

        const items = (posts ?? [])
          .map(
            (p) => `
  <item>
    <title>${escapeXml(p.title)}</title>
    <link>${BASE_URL}/blog/${p.slug}</link>
    <guid isPermaLink="true">${BASE_URL}/blog/${p.slug}</guid>
    ${p.published_at ? `<pubDate>${new Date(p.published_at).toUTCString()}</pubDate>` : ""}
    ${p.excerpt ? `<description>${escapeXml(p.excerpt)}</description>` : ""}
  </item>`,
          )
          .join("");

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Plateforme Santé — Blog</title>
    <link>${BASE_URL}/blog</link>
    <description>Articles santé, prévention et innovations médicales.</description>
    <language>fr-FR</language>
    ${items}
  </channel>
</rss>`;

        return new Response(xml, {
          headers: {
            "Content-Type": "application/rss+xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
