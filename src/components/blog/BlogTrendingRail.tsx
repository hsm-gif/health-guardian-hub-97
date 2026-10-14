import { Flame } from "lucide-react";
import type { BlogPostSummary } from "@/lib/blog.functions";
import { BlogCard } from "./BlogCard";
import { useI18n } from "@/lib/i18n";

export function BlogTrendingRail({ posts }: { posts: BlogPostSummary[] }) {
  const { t } = useI18n();
  if (!posts.length) return null;
  return (
    <section className="mb-10">
      <div className="mb-3 flex items-center gap-2">
        <Flame className="h-4 w-4 text-destructive" />
        <h2 className="text-sm font-bold uppercase tracking-wider">{t("blog_trends")}</h2>
        <div className="ms-2 h-px flex-1 bg-border" />
      </div>
      <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
        {posts.map((p) => (
          <BlogCard key={p.id} post={p} variant="rail" />
        ))}
      </div>
    </section>
  );
}
