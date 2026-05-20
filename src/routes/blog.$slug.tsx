import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPostBySlug } from "@/lib/blog.functions";
import {
  articleJsonLd,
  breadcrumbJsonLd,
  jsonLdScript,
} from "@/lib/seo-jsonld";
import { ArrowLeft } from "lucide-react";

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
        {
          name: "description",
          content: p.seo_description ?? p.excerpt ?? p.title,
        },
        { property: "og:title", content: p.title },
        {
          property: "og:description",
          content: p.excerpt ?? p.title,
        },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
        ...(p.cover_url
          ? [{ property: "og:image", content: p.cover_url }]
          : []),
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
  return (
    <article className="container mx-auto max-w-3xl px-4 py-12">
      <Link
        to="/blog"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Blog
      </Link>
      <h1 className="mb-3 text-4xl font-bold">{post.title}</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {post.published_at &&
          new Date(post.published_at).toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        {" · "}
        {post.reading_minutes} min de lecture
      </p>
      {post.cover_url && (
        <img
          src={post.cover_url}
          alt=""
          className="mb-8 aspect-video w-full rounded-lg object-cover"
        />
      )}
      <div className="prose prose-slate max-w-none dark:prose-invert">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content_md}</ReactMarkdown>
      </div>
    </article>
  );
}
