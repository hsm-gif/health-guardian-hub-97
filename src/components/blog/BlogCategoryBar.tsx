import { cn } from "@/lib/utils";

export function BlogCategoryBar({
  categories,
  active,
  onSelect,
}: {
  categories: string[];
  active: string | null;
  onSelect: (cat: string | null) => void;
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-6 border-b bg-background/95 backdrop-blur px-4">
      <div className="no-scrollbar flex gap-1 overflow-x-auto py-2">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn(
            "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition",
            active === null
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted",
          )}
        >
          À la une
        </button>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onSelect(c)}
            className={cn(
              "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition",
              active === c
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted",
            )}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}
