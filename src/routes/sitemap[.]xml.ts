import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { SITE_BASE_URL } from "@/lib/seo-jsonld";

const BASE_URL = SITE_BASE_URL;

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const staticEntries: SitemapEntry[] = [
          { path: "/", changefreq: "weekly", priority: "1.0" },
          { path: "/about", changefreq: "monthly", priority: "0.6" },
          { path: "/contact", changefreq: "monthly", priority: "0.6" },
          { path: "/pricing", changefreq: "monthly", priority: "0.7" },
          { path: "/blog", changefreq: "weekly", priority: "0.8" },
          { path: "/faq", changefreq: "monthly", priority: "0.7" },
          { path: "/comment-ca-marche", changefreq: "monthly", priority: "0.7" },
          { path: "/aide", changefreq: "weekly", priority: "0.7" },
          { path: "/aide/nouveautes", changefreq: "weekly", priority: "0.5" },
          { path: "/press", changefreq: "monthly", priority: "0.5" },
          { path: "/legal/privacy", changefreq: "yearly", priority: "0.3" },
          { path: "/legal/terms", changefreq: "yearly", priority: "0.3" },
        ];

        const dynamic: SitemapEntry[] = [];
        try {
          const { data: posts } = await supabaseAdmin
            .from("blog_posts")
            .select("slug, published_at, updated_at")
            .eq("status", "published");
          for (const p of posts ?? []) {
            dynamic.push({
              path: `/blog/${p.slug}`,
              lastmod: (p.updated_at ?? p.published_at ?? undefined)?.slice(0, 10),
              changefreq: "monthly",
              priority: "0.7",
            });
          }
        } catch {
          /* ignore — sitemap stays serving the static portion */
        }
        try {
          const { data: articles } = await supabaseAdmin
            .from("help_articles")
            .select("slug, updated_at")
            .eq("status", "published");
          for (const a of articles ?? []) {
            dynamic.push({
              path: `/aide/${a.slug}`,
              lastmod: a.updated_at.slice(0, 10),
              changefreq: "monthly",
              priority: "0.6",
            });
          }
        } catch {
          /* ignore — help articles are optional in the sitemap */
        }

        const all = [...staticEntries, ...dynamic];
        const urls = all
          .map((e) =>
            [
              `  <url>`,
              `    <loc>${BASE_URL}${e.path}</loc>`,
              e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
              e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
              e.priority ? `    <priority>${e.priority}</priority>` : null,
              `  </url>`,
            ]
              .filter(Boolean)
              .join("\n"),
          )
          .join("\n");

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=3600",
          },
        });
      },
    },
  },
});
