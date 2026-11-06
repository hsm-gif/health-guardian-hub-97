import { createFileRoute, Link, notFound, type ErrorComponentProps } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPostBySlug, listPublishedPosts, listTrendingPosts } from "@/lib/blog.functions";
import { PostInteractions } from "@/components/blog/PostInteractions";
import { articleJsonLd, breadcrumbJsonLd, jsonLdScript } from "@/lib/seo-jsonld";
import { ArrowLeft, Flame, Stethoscope, Building2, Clock, Eye } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SharePost } from "@/components/blog/SharePost";
import { BlogCard } from "@/components/blog/BlogCard";
import { BlogSidebar } from "@/components/blog/BlogSidebar";
import { BlogAdBlock } from "@/components/blog/BlogAdBlock";

import { useMemo } from "react";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { useI18n } from "@/lib/i18n";
import { localeFor } from "@/lib/format";
const BASE_URL = "https://health-guardian-hub-97.lovable.app";

export const Route = createFileRoute("/blog/$slug")({
  loader: async ({ params }) => {
    const { post } = await getPostBySlug({ data: { slug: params.slug } });
    if (!post) throw notFound();
    return { post };
  },
  head: ({ params, loaderData }) => {
    if (!loaderData?.post) return {};
    const p = loaderData.post;
    const url = `${BASE_URL}/blog/${params.slug}`;
    return {
      meta: [
        { title: `${p.seo_title ?? p.title} — Blog Santé` },
        { name: "description", content: p.seo_description ?? p.excerpt ?? p.title },
        { property: "og:title", content: p.title },
        { property: "og:description", content: p.excerpt ?? p.title },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        ...(p.cover_url ? [{ property: "og:image", content: p.cover_url }] : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        jsonLdScript(
          articleJsonLd({
            title: p.title,
            url,
            description: p.excerpt,
            image: p.cover_url,
            datePublished: p.published_at,
          }),
        ),
        jsonLdScript(
          breadcrumbJsonLd([
            { name: "Accueil", url: "/" },
            { name: "Blog", url: "/blog" },
            { name: p.title, url: `/blog/${params.slug}` },
          ]),
        ),
      ],
    };
  },
  notFoundComponent: BlogNotFound,
  errorComponent: BlogError,
  component: withPublicLayout(BlogPostPage),
});

function BlogNotFound() {
  const { t } = useI18n();
  return (
    <div className="container mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">{t("help_not_found")}</h1>
      <Link to="/blog" className="mt-6 inline-block text-primary underline">
        {t("blog_back")}
      </Link>
    </div>
  );
}

function BlogError({ error }: ErrorComponentProps) {
  const { t } = useI18n();
  return (
    <div className="container mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">{t("error")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? error.message : String(error)}
      </p>
      <Link to="/blog" className="mt-6 inline-block text-primary underline">
        {t("blog_back")}
      </Link>
    </div>
  );
}

function BlogPostPage() {
  const { t, lang } = useI18n();
  const { post } = Route.useLoaderData();
  const isHtml = post.content_md.trim().startsWith("<");
  const primaryTag = post.tags?.[0];

  const listFetcher = useServerFn(listPublishedPosts);
  const trendingFetcher = useServerFn(listTrendingPosts);
  const { data: relatedRes } = useQuery({
    queryKey: ["blog", "related", primaryTag ?? "none"],
    queryFn: () => listFetcher({ data: { limit: 10, tag: primaryTag ?? null } }),
  });
  const { data: trendingRes } = useQuery({
    queryKey: ["blog", "sidebar-trending"],
    queryFn: () => trendingFetcher({ data: { limit: 5 } }),
  });

  const related = useMemo(
    () => (relatedRes?.posts ?? []).filter((p) => p.id !== post.id).slice(0, 4),
    [relatedRes, post.id],
  );
  const recommended = useMemo(
    () => (relatedRes?.posts ?? []).filter((p) => p.id !== post.id).slice(0, 6),
    [relatedRes, post.id],
  );

  return (
    <div className="bg-background">
      {/* HERO */}
      <section className="relative">
        {post.cover_url ? (
          <div className="relative h-[60vh] min-h-[380px] w-full overflow-hidden">
            <img
              src={post.cover_url}
              alt={post.cover_alt ?? ""}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/10" />
            <div className="absolute inset-x-0 bottom-0">
              <div className="container mx-auto max-w-6xl px-4 pb-10 text-white">
                <Link
                  to="/blog"
                  className="mb-4 inline-flex items-center gap-1 text-xs uppercase tracking-wider text-white/80 hover:text-white"
                >
                  <ArrowLeft className="h-3 w-3" /> {t("landing_nav_blog")}
                </Link>
                <div className="flex flex-wrap gap-2">
                  {post.featured_rank && post.featured_rank <= 10 && (
                    <Badge className="gap-1 bg-destructive text-destructive-foreground">
                      <Flame className="h-3 w-3" /> {t("blog_trending")}
                    </Badge>
                  )}
                  {primaryTag && (
                    <span className="rounded-sm bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                      {primaryTag}
                    </span>
                  )}
                </div>
                <h1 className="mt-3 font-kufic text-4xl font-bold leading-tight md:text-6xl">
                  {post.title}
                </h1>
                {post.excerpt && (
                  <p className="mt-3 max-w-3xl text-base text-white/85 md:text-lg">
                    {post.excerpt}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="container mx-auto max-w-6xl px-4 pt-10">
            <Link
              to="/blog"
              className="mb-4 inline-flex items-center gap-1 text-xs uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3 w-3" /> {t("landing_nav_blog")}
            </Link>
            <h1 className="font-kufic text-4xl font-bold md:text-5xl">{post.title}</h1>
          </div>
        )}
      </section>

      {/* BREADCRUMB + RETURN LINK */}
      <div className="border-b bg-muted/30">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-xs">
          <nav className="flex items-center gap-1.5 text-muted-foreground">
            <Link to="/" className="hover:text-foreground">
              {t("landing_nav_home")}
            </Link>
            <span>›</span>
            <Link to="/blog" className="hover:text-foreground">
              {t("landing_nav_blog")}
            </Link>
            <span>›</span>
            <span className="line-clamp-1 text-foreground">{post.title}</span>
          </nav>
        </div>
      </div>

      {/* AUTHOR / SHARE BAR */}
      <div className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
        <div className="container mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {post.author && (
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                {post.author.avatar_url ? <AvatarImage src={post.author.avatar_url} /> : null}
                <AvatarFallback>{(post.author.full_name ?? "?").charAt(0)}</AvatarFallback>
              </Avatar>
              <div>
                <Link
                  to="/u/$id"
                  params={{ id: post.author.id }}
                  className="text-sm font-semibold hover:underline"
                >
                  {post.author.full_name ?? t("blog_author")}
                </Link>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span>{post.author.is_doctor ? t("doctor") : t("blog_writer")}</span>
                  {post.author.clinic && (
                    <>
                      <span>·</span>
                      <Link
                        to="/clinic/$slug"
                        params={{ slug: post.author.clinic.slug }}
                        className="hover:underline"
                      >
                        {post.author.clinic.name}
                      </Link>
                    </>
                  )}
                  {post.published_at && (
                    <>
                      <span>·</span>
                      <span>
                        {new Date(post.published_at).toLocaleDateString(localeFor(lang), {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {post.reading_minutes} min
                  </span>
                  {post.view_count != null && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3 w-3" /> {post.view_count}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
          <div className="flex items-center gap-2">
            {post.author?.is_doctor && (
              <Link
                to="/book/$doctorId"
                params={{ doctorId: post.author.id }}
                className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
              >
                <Stethoscope className="h-3.5 w-3.5" /> {t("nav_profile")}
              </Link>
            )}
            {post.author?.clinic && (
              <Link
                to="/clinic/$slug"
                params={{ slug: post.author.clinic.slug }}
                className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
              >
                <Building2 className="h-3.5 w-3.5" /> {t("msg_clinic_fallback")}
              </Link>
            )}
            <SharePost
              url={`${BASE_URL}/blog/${post.slug}`}
              title={post.title}
              text={post.excerpt ?? post.title}
            />
          </div>
        </div>
      </div>

      {/* BODY: article + sidebar */}
      <div className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
          <article className="min-w-0">
            <div className="prose prose-slate prose-lg max-w-none dark:prose-invert prose-headings:font-kufic">
              {isHtml ? (
                <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content_md) }} />
              ) : (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content_md}</ReactMarkdown>
              )}
            </div>

            {/* IN-ARTICLE AD */}
            <BlogAdBlock variant="banner" surface="feed" keywords={post.tags ?? undefined} />

            {/* tags */}
            {post.tags?.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-2 border-t pt-6">
                {post.tags.map((t: string) => (
                  <Badge key={t} variant="secondary" className="text-[11px]">
                    #{t}
                  </Badge>
                ))}
              </div>
            )}
          </article>

          <BlogSidebar related={related.slice(0, 4)} trending={trendingRes?.posts ?? []} />
        </div>

        {/* FOOTER AD before recommended */}
        <BlogAdBlock variant="banner" surface="feed" />

        {/* RECOMMENDED */}
        {recommended.length > 0 && (
          <section className="mt-12 border-t pt-10">
            <div className="mb-4 flex items-center gap-2">
              <h2 className="font-kufic text-xl font-bold uppercase tracking-wide">
                {t("blog_recommended")}
              </h2>
              <div className="ms-2 h-px flex-1 bg-border" />
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {recommended.map((p) => (
                <BlogCard key={p.id} post={p} variant="medium" />
              ))}
            </div>
          </section>
        )}

        <div className="mt-12 border-t pt-10">
          <PostInteractions
            postId={post.id}
            slug={post.slug}
            initialScore={post.vote_score ?? 0}
            initialViews={post.view_count ?? 0}
            initialComments={post.comment_count ?? 0}
          />
        </div>
      </div>
    </div>
  );
}
