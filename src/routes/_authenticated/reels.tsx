import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Upload } from "lucide-react";
import { listReelsFeed } from "@/lib/reels.functions";
import { ReelPlayer, type ReelItem } from "@/components/reels/ReelPlayer";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/reels")({
  component: ReelsPage,
});

function ReelsPage() {
  const { t } = useI18n();
  const [category, setCategory] = useState<"all" | "social" | "medical">("all");
  const [muted, setMuted] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fetchFeed = useServerFn(listReelsFeed);

  const q = useInfiniteQuery({
    queryKey: ["reels-feed", category],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      fetchFeed({ data: { cursor: pageParam, category, limit: 8 } }),
    getNextPageParam: (last) => last.nextCursor,
  });

  const items = useMemo<ReelItem[]>(
    () => q.data?.pages.flatMap((p) => p.items as ReelItem[]) ?? [],
    [q.data],
  );

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.intersectionRatio > 0.7) {
            const id = (e.target as HTMLElement).dataset.id ?? null;
            if (id) setActiveId(id);
          }
        }
      },
      { root: el, threshold: [0.7] },
    );
    el.querySelectorAll("[data-id]").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [items.length]);

  // Prefetch when close to bottom
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onScroll = () => {
      if (
        el.scrollTop + el.clientHeight >= el.scrollHeight - el.clientHeight &&
        q.hasNextPage &&
        !q.isFetchingNextPage
      ) {
        q.fetchNextPage();
      }
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [q]);

  return (
    <div className="fixed inset-0 top-14 flex flex-col bg-black text-white">
      <div className="absolute left-0 right-0 top-0 z-10 flex items-center justify-between p-3">
        <Tabs value={category} onValueChange={(v) => setCategory(v as typeof category)}>
          <TabsList className="bg-black/40">
            <TabsTrigger value="all">{t("cat_all")}</TabsTrigger>
            <TabsTrigger value="social">{t("cat_social")}</TabsTrigger>
            <TabsTrigger value="medical">{t("cat_medical")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button asChild size="sm" variant="secondary">
          <Link to="/reels/upload">
            <Upload className="me-1 h-4 w-4" /> {t("grp_publish")}
          </Link>
        </Button>
      </div>

      <div
        ref={listRef}
        className="h-full snap-y snap-mandatory overflow-y-scroll scroll-smooth"
        style={{ scrollSnapType: "y mandatory" }}
      >
        {items.length === 0 && !q.isLoading && (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <p className="opacity-80">{t("reel_none")}</p>
            <Button asChild>
              <Link to="/reels/upload">{t("reel_publish_first")}</Link>
            </Button>
          </div>
        )}
        {items.map((item) => (
          <div key={item.id} data-id={item.id} className="h-full w-full snap-start">
            <ReelPlayer
              item={item}
              active={activeId === item.id}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              onOpenComments={() => {
                /* comments dialog to be added */
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
