import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPostBySlug } from "@/lib/blog.functions";
import { PostInteractions } from "@/components/blog/PostInteractions";
import {
  articleJsonLd,
  breadcrumbJsonLd,
  jsonLdScript,
} from "@/lib/seo-jsonld";
import { ArrowLeft, Flame, Stethoscope, Building2 } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SharePost } from "@/components/blog/SharePost";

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
  notFoundComponent: () => (
    <div className="container mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="text-3xl font-bold">Article introuvable</h1>
      <Link to="/blog" className="mt-6 inline-block text-primary underline">
        Retour au blog
      </Link>
    </div>
  ),
  errorComponent: ({ error }) => (
    <div className="container mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">Erreur</h1>
      <p className="mt-2 text-sm text-muted-foreground">{error.message}</p>
      <Link to="/blog" className="mt-6 inline-block text-primary underline">
        Retour au blog
      </Link>
    </div>
  ),
  component: BlogPostPage,
});

function BlogPostPage() {
  const { post } = Route.useLoaderData();
  const isHtml = post.content_md.trim().startsWith("<");

  return (
    <article className="container mx-auto max-w-3xl px-4 py-12">
      <Link
        to="/blog"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Blog
      </Link>
      {post.featured_rank && post.featured_rank <= 10 && (
        <Badge className="mb-3 gap-1">
          <Flame className="h-3 w-3" /> Tendance
        </Badge>
      )}
      <h1 className="mb-3 text-4xl font-bold">{post.title}</h1>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {post.published_at &&
            new Date(post.published_at).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          {" · "}
          {post.reading_minutes} min de lecture
        </p>
        <SharePost
          url={`${BASE_URL}/blog/${post.slug}`}
          title={post.title}
          text={post.excerpt ?? post.title}
        />
      </div>

      {post.cover_url && (
        <img
          src={post.cover_url}
          alt={post.cover_alt ?? ""}
          className="mb-8 aspect-video w-full rounded-lg object-cover"
        />
      )}

      {post.author && (
        <div className="mb-8 flex items-center gap-3 rounded-xl border bg-card p-4">
          <Avatar className="h-12 w-12">
            {post.author.avatar_url ? <AvatarImage src={post.author.avatar_url} /> : null}
            <AvatarFallback>{(post.author.full_name ?? "?").charAt(0)}</AvatarFallback>
          </Avatar>
          <div className="flex-1">
            <p className="font-semibold">{post.author.full_name ?? "Auteur"}</p>
            <p className="text-xs text-muted-foreground">
              {post.author.is_doctor ? "Médecin" : "Rédacteur"}
              {post.author.clinic ? ` · ${post.author.clinic.name}` : ""}
            </p>
          </div>
          <div className="flex gap-2">
            {post.author.is_doctor && (
              <Link
                to="/book/$doctorId"
                params={{ doctorId: post.author.id }}
                className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
              >
                <Stethoscope className="h-3.5 w-3.5" /> Voir le profil
              </Link>
            )}
            {post.author.clinic && (
              <Link
                to="/clinic/$slug"
                params={{ slug: post.author.clinic.slug }}
                className="inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs hover:bg-accent"
              >
                <Building2 className="h-3.5 w-3.5" /> Cabinet
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="prose prose-slate max-w-none dark:prose-invert">
        {isHtml ? (
          <div dangerouslySetInnerHTML={{ __html: post.content_md }} />
        ) : (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content_md}</ReactMarkdown>
        )}
      </div>

      <PostInteractions
        postId={post.id}
        slug={post.slug}
        initialScore={post.vote_score ?? 0}
        initialViews={post.view_count ?? 0}
        initialComments={post.comment_count ?? 0}
      />
    </article>
  );
}
