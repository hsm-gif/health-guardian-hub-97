import { Flame } from "lucide-react";
import type { BlogPostSummary } from "@/lib/blog.functions";
import { BlogCard } from "./BlogCard";
import { BlogAdBlock } from "./BlogAdBlock";
import { useI18n } from "@/lib/i18n";

export function BlogSidebar({
  related,
  trending,
}: {
  related: BlogPostSummary[];
  trending: BlogPostSummary[];
}) {
  const { t } = useI18n();
  return (
    <aside className="space-y-8">
      {related.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("blog_read_also")}
          </h3>
          <div>
            {related.map((p) => (
              <BlogCard key={p.id} post={p} variant="compact" />
            ))}
          </div>
        </div>
      )}
      <BlogAdBlock variant="sidebar" surface="sidebar" />
      {trending.length > 0 && (
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            <Flame className="h-3.5 w-3.5 text-destructive" /> {t("blog_trends")}
          </h3>
          <div>
            {trending.map((p, i) => (
              <div key={p.id} className="flex gap-3 border-b border-border/60 py-3 last:border-b-0">
                <span className="font-kufic text-2xl font-bold leading-none text-muted-foreground/40">
                  {i + 1}
                </span>
                <a
                  href={`/blog/${p.slug}`}
                  className="line-clamp-3 text-sm font-semibold leading-snug hover:underline"
                >
                  {p.title}
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
