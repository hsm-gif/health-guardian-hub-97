import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { SITE_BASE_URL } from "@/lib/seo-jsonld";

// robots.txt with the site's own address (VITE_PUBLIC_SITE_URL), replacing a
// static file that named the Lovable domain.
const ROBOTS = [
  "User-agent: *",
  "Allow: /",
  "",
  "Disallow: /admin",
  "Disallow: /clinic",
  "Disallow: /dashboard",
  "Disallow: /api/",
  "",
  `Sitemap: ${SITE_BASE_URL}/sitemap.xml`,
  "",
].join("\n");

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: async () =>
        new Response(ROBOTS, {
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        }),
    },
  },
});
