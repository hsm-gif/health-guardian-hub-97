import type { BlogPostSummary } from "@/lib/blog.functions";
import { BlogCard } from "./BlogCard";

export function BlogCategorySection({
  title,
  posts,
}: {
  title: string;
  posts: BlogPostSummary[];
}) {
  if (posts.length < 2) return null;
  const [hero, ...rest] = posts;
  return (
    <section className="mb-10">
      <div className="mb-4 flex items-center gap-2">
        <h2 className="font-kufic text-xl font-bold uppercase tracking-wide">{title}</h2>
        <div className="ml-2 h-px flex-1 bg-border" />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <BlogCard post={hero} variant="medium" />
        <div className="flex flex-col">
          {rest.slice(0, 4).map((p) => (
            <BlogCard key={p.id} post={p} variant="list" />
          ))}
        </div>
      </div>
    </section>
  );
}
