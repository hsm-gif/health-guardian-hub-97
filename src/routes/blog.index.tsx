import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { X, SlidersHorizontal } from "lucide-react";
import {
  listPublishedPosts,
  listTrendingPosts,
  type BlogPostSummary,
} from "@/lib/blog.functions";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { BlogCard } from "@/components/blog/BlogCard";
import { BlogCategoryBar } from "@/components/blog/BlogCategoryBar";
import { BlogTrendingRail } from "@/components/blog/BlogTrendingRail";
import { BlogCategorySection } from "@/components/blog/BlogCategorySection";
import { BlogAdBlock } from "@/components/blog/BlogAdBlock";
import { HomeOrProfileLink } from "@/components/HomeOrProfileLink";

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

function topCategories(posts: BlogPostSummary[], n = 8): string[] {
  const counts = new Map<string, number>();
  for (const p of posts) {
    for (const t of p.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([t]) => t);
}

function groupByCategory(
  posts: BlogPostSummary[],
  cats: string[],
): Array<{ cat: string; items: BlogPostSummary[] }> {
  const groups: Array<{ cat: string; items: BlogPostSummary[] }> = [];
  for (const cat of cats) {
    const items = posts.filter((p) => p.tags?.includes(cat));
    if (items.length >= 3) groups.push({ cat, items });
  }
  return groups;
}

function BlogIndex() {
  const fetcher = useServerFn(listPublishedPosts);
  const trendingFetcher = useServerFn(listTrendingPosts);
  const { data, isLoading } = useQuery({
    queryKey: ["blog", "list"],
    queryFn: () => fetcher({ data: { limit: 50 } }),
  });
  const { data: trending } = useQuery({
    queryKey: ["blog", "trending"],
    queryFn: () => trendingFetcher({ data: { limit: 8 } }),
  });

  const [activeCat, setActiveCat] = useState<string | null>(null);

  const posts = data?.posts ?? [];
  const cats = useMemo(() => topCategories(posts), [posts]);
  const filtered = useMemo(
    () => (activeCat ? posts.filter((p) => p.tags?.includes(activeCat)) : posts),
    [posts, activeCat],
  );

  const lead = filtered[0];
  const topRow = filtered.slice(1, 5);
  const featuredGrid = filtered.slice(5, 9);
  const categoryGroups = useMemo(
    () =>
      activeCat ? [] : groupByCategory(posts.slice(9), cats.slice(0, 4)),
    [posts, cats, activeCat],
  );
  const usedIds = new Set([
    ...(lead ? [lead.id] : []),
    ...topRow.map((p) => p.id),
    ...featuredGrid.map((p) => p.id),
    ...categoryGroups.flatMap((g) => g.items.slice(0, 5).map((p) => p.id)),
  ]);
  const more = filtered.filter((p) => !usedIds.has(p.id)).slice(0, 12);

  return (
    <div className="container mx-auto max-w-7xl px-4 py-6">
      <header className="mb-4 flex items-end justify-between gap-4 border-b pb-4">
        <div>
          <div className="mb-2">
            <HomeOrProfileLink variant="inline" className="-ml-2" />
          </div>
          <h1 className="font-kufic text-4xl font-bold tracking-tight md:text-5xl">
            Blog Santé
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Articles, conseils et innovations pour mieux soigner.
          </p>
        </div>
        <p className="hidden text-xs uppercase tracking-wider text-muted-foreground md:block">
          {new Date().toLocaleDateString("fr-FR", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
      </header>

      <BlogCategoryBar categories={cats} active={activeCat} onSelect={setActiveCat} />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-[420px] md:col-span-2" />
          <div className="grid gap-4">
            <Skeleton className="h-[200px]" />
            <Skeleton className="h-[200px]" />
          </div>
        </div>
      ) : !filtered.length ? (
        <div className="py-20 text-center">
          <SlidersHorizontal className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
          <p className="text-muted-foreground">
            Aucun article {activeCat ? `dans « ${activeCat} »` : "publié pour le moment"}.
          </p>
          {activeCat && (
            <Button variant="outline" size="sm" className="mt-4" onClick={() => setActiveCat(null)}>
              <X className="mr-1.5 h-3.5 w-3.5" />
              Réinitialiser le filtre
            </Button>
          )}
        </div>
      ) : activeCat ? (
        /* ─── FILTERED BY CATEGORY ─── */
        <>
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="font-kufic text-xl font-bold">
                Articles dans « {activeCat} »
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {filtered.length} article{filtered.length > 1 ? "s" : ""} trouvé{filtered.length > 1 ? "s" : ""}
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setActiveCat(null)}>
              <X className="mr-1.5 h-3.5 w-3.5" />
              Effacer le filtre
            </Button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((p) => (
              <BlogCard key={p.id} post={p} variant="medium" />
            ))}
          </div>
        </>
      ) : (
        /* ─── PORTAIL MSN/YAHOO (pas de filtre) ─── */
        <>
          {/* HERO ROW: lead + 4 secondary stacked */}
          {lead && (
            <section className="mb-10 grid gap-4 md:grid-cols-3">
              <div className="md:col-span-2">
                <BlogCard post={lead} variant="lead" />
              </div>
              <div className="grid gap-3">
                {topRow.slice(0, 4).map((p) => (
                  <BlogCard key={p.id} post={p} variant="list" />
                ))}
              </div>
            </section>
          )}

          {/* TRENDING RAIL */}
          {trending?.posts && trending.posts.length > 1 && (
            <BlogTrendingRail posts={trending.posts} />
          )}

          {/* AD BANNER A */}
          <BlogAdBlock variant="banner" surface="feed" />

          {/* FEATURED GRID */}
          {featuredGrid.length > 0 && (
            <section className="mb-10">
              <div className="mb-4 flex items-center gap-2">
                <h2 className="font-kufic text-xl font-bold uppercase tracking-wide">
                  À la une
                </h2>
                <div className="ml-2 h-px flex-1 bg-border" />
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {featuredGrid.map((p) => (
                  <BlogCard key={p.id} post={p} variant="medium" />
                ))}
              </div>
            </section>
          )}

          {/* PER-CATEGORY SECTIONS — ad after the 2nd */}
          {categoryGroups.map((g, idx) => (
            <div key={g.cat}>
              <BlogCategorySection title={g.cat} posts={g.items} />
              {idx === 1 && (
                <BlogAdBlock variant="banner" surface="feed" keywords={[g.cat]} />
              )}
            </div>
          ))}

          {/* MORE */}
          {more.length > 0 && (
            <section className="mb-10">
              <div className="mb-4 flex items-center gap-2">
                <h2 className="font-kufic text-xl font-bold uppercase tracking-wide">
                  Plus d'articles
                </h2>
                <div className="ml-2 h-px flex-1 bg-border" />
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {more.map((p) => (
                  <BlogCard key={p.id} post={p} variant="medium" />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
