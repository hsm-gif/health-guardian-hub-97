import { Link } from "@tanstack/react-router";
import { Eye, MessageCircle, ArrowBigUp, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BlogPostSummary } from "@/lib/blog.functions";

export type BlogCardVariant = "lead" | "medium" | "compact" | "rail" | "list";

function categoryHueClass(tag: string | undefined) {
  if (!tag) return "text-primary";
  // Stable hash → small palette of token-based accents
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  const opts = ["text-primary", "text-accent-foreground", "text-success", "text-destructive"];
  return opts[h % opts.length];
}

function fmtDate(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
}

function compactNum(n: number | undefined) {
  if (!n) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

export function BlogCard({
  post,
  variant = "medium",
  showMeta = true,
}: {
  post: BlogPostSummary;
  variant?: BlogCardVariant;
  showMeta?: boolean;
}) {
  const cat = post.tags?.[0];
  const catColor = categoryHueClass(cat);

  if (variant === "lead") {
    return (
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="group relative block h-full min-h-[420px] overflow-hidden rounded-xl bg-card"
      >
        {post.cover_url ? (
          <img
            src={post.cover_url}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="absolute inset-0 bg-muted" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />
        <div className="relative flex h-full flex-col justify-end p-6 text-white">
          {cat && (
            <span className="mb-3 inline-flex w-fit items-center rounded-sm bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
              {cat}
            </span>
          )}
          <h2 className="font-kufic text-3xl font-bold leading-tight group-hover:underline md:text-4xl">
            {post.title}
          </h2>
          {post.excerpt && (
            <p className="mt-2 line-clamp-2 text-sm text-white/85">{post.excerpt}</p>
          )}
          {showMeta && (
            <div className="mt-3 flex items-center gap-3 text-xs text-white/80">
              <span>{fmtDate(post.published_at)}</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3 w-3" /> {post.reading_minutes} min
              </span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3 w-3" /> {compactNum(post.view_count)}
              </span>
            </div>
          )}
        </div>
      </Link>
    );
  }

  if (variant === "compact" || variant === "list") {
    return (
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="group flex gap-3 border-b border-border/60 py-3 last:border-b-0"
      >
        {post.cover_url && (
          <img
            src={post.cover_url}
            alt=""
            loading="lazy"
            className="h-20 w-28 flex-shrink-0 rounded-md object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          {cat && (
            <span className={cn("text-[10px] font-bold uppercase tracking-wider", catColor)}>
              {cat}
            </span>
          )}
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug group-hover:underline">
            {post.title}
          </h3>
          {showMeta && (
            <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
              <span>{fmtDate(post.published_at)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="h-3 w-3" /> {compactNum(post.view_count)}
              </span>
            </div>
          )}
        </div>
      </Link>
    );
  }

  if (variant === "rail") {
    return (
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className="group block w-64 flex-shrink-0 snap-start"
      >
        <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted">
          {post.cover_url && (
            <img
              src={post.cover_url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition group-hover:scale-105"
            />
          )}
          {post.featured_rank != null && post.featured_rank <= 3 && (
            <span className="absolute left-2 top-2 rounded-sm bg-destructive px-1.5 py-0.5 text-[10px] font-bold uppercase text-destructive-foreground">
              #{post.featured_rank}
            </span>
          )}
        </div>
        <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:underline">
          {post.title}
        </h3>
        {showMeta && (
          <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3 w-3" /> {compactNum(post.view_count)}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="h-3 w-3" /> {compactNum(post.comment_count)}
            </span>
          </div>
        )}
      </Link>
    );
  }

  // medium (default)
  return (
    <Link
      to="/blog/$slug"
      params={{ slug: post.slug }}
      className="group block overflow-hidden rounded-lg bg-card transition hover:-translate-y-0.5"
    >
      {post.cover_url && (
        <div className="aspect-video overflow-hidden bg-muted">
          <img
            src={post.cover_url}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        </div>
      )}
      <div className="p-3">
        {cat && (
          <span className={cn("text-[10px] font-bold uppercase tracking-wider", catColor)}>
            {cat}
          </span>
        )}
        <h3 className="mt-1 line-clamp-2 font-kufic text-base font-semibold leading-snug group-hover:underline md:text-lg">
          {post.title}
        </h3>
        {showMeta && (
          <div className="mt-2 flex items-center gap-3 text-[11px] text-muted-foreground">
            <span>{fmtDate(post.published_at)}</span>
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3 w-3" /> {compactNum(post.view_count)}
            </span>
            <span className="inline-flex items-center gap-1">
              <MessageCircle className="h-3 w-3" /> {compactNum(post.comment_count)}
            </span>
            <span className="inline-flex items-center gap-1">
              <ArrowBigUp className="h-3 w-3" /> {compactNum(post.vote_score)}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
