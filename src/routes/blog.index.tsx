import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listPublishedPosts, listTrendingPosts } from "@/lib/blog.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Flame, Eye, ArrowBigUp, MessageCircle } from "lucide-react";

const BASE_URL = "https://health-guardian-hub-97.lovable.app";

export const Route = createFileRoute("/blog/")({
  component: BlogIndex,
  head: () => ({
    meta: [
      { title: "Blog Santé — Plateforme Santé" },
      {
        name: "description",
        content:
          "Articles santé, prévention, innovations médicales et conseils des professionnels.",
      },
      { property: "og:title", content: "Blog Santé" },
      {
        property: "og:description",
        content: "Articles, conseils et actualités santé.",
      },
      { property: "og:url", content: `${BASE_URL}/blog` },
      { property: "og:type", content: "website" },
    ],
    links: [{ rel: "canonical", href: `${BASE_URL}/blog` }],
  }),
});

function BlogIndex() {
  const fetcher = useServerFn(listPublishedPosts);
  const { data, isLoading } = useQuery({
    queryKey: ["blog", "list"],
    queryFn: () => fetcher({ data: { limit: 30 } }),
  });

  return (
    <div className="container mx-auto max-w-5xl px-4 py-12">
      <h1 className="mb-2 text-4xl font-bold">Blog Santé</h1>
      <p className="mb-8 text-muted-foreground">
        Articles, conseils et innovations pour mieux soigner.
      </p>

      {isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : !data?.posts.length ? (
        <p className="text-muted-foreground">Aucun article publié pour le moment.</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          {data.posts.map((p) => (
            <Link key={p.id} to="/blog/$slug" params={{ slug: p.slug }} className="group">
              <Card className="h-full overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
                {p.cover_url && (
                  <img
                    src={p.cover_url}
                    alt=""
                    loading="lazy"
                    className="aspect-video w-full object-cover"
                  />
                )}
                <CardContent className="p-5">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {p.tags.slice(0, 3).map((t) => (
                      <Badge key={t} variant="secondary" className="text-[10px]">
                        {t}
                      </Badge>
                    ))}
                  </div>
                  <h2 className="text-xl font-semibold group-hover:text-primary">
                    {p.title}
                  </h2>
                  {p.excerpt && (
                    <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                      {p.excerpt}
                    </p>
                  )}
                  <p className="mt-3 text-xs text-muted-foreground">
                    {p.published_at &&
                      new Date(p.published_at).toLocaleDateString("fr-FR")}
                    {" · "}
                    {p.reading_minutes} min
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
