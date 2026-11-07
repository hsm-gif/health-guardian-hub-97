import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Radio, Users } from "lucide-react";
import { listLiveStreams } from "@/lib/live.functions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CoinBalance } from "@/components/live/CoinBalance";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/live/")({
  component: LiveIndex,
});

function LiveIndex() {
  const { t } = useI18n();
  const [category, setCategory] = useState<"all" | "social" | "medical">("all");
  const fetchList = useServerFn(listLiveStreams);
  const { data, isLoading } = useQuery({
    queryKey: ["live-list", category],
    queryFn: () => fetchList({ data: { category, status: "live", limit: 30 } }),
    refetchInterval: 15000,
  });

  return (
    <div className="container mx-auto max-w-5xl space-y-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2">
            <Radio className="h-6 w-6 text-destructive" /> {t("live_lives")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("live_desc")}</p>
        </div>
        <div className="flex items-center gap-2">
          <CoinBalance />
          <Button asChild>
            <Link to="/live/new">{t("live_go_live")}</Link>
          </Button>
        </div>
      </div>

      {/* A filter, not tabs: no panel to point to (aria-controls). */}
      <ToggleGroup
        type="single"
        value={category}
        onValueChange={(v) => v && setCategory(v as typeof category)}
        aria-label={t("category")}
        className="justify-start"
      >
        <ToggleGroupItem value="all">{t("cat_all")}</ToggleGroupItem>
        <ToggleGroupItem value="social">{t("cat_social")}</ToggleGroupItem>
        <ToggleGroupItem value="medical">{t("cat_medical")}</ToggleGroupItem>
      </ToggleGroup>

      {isLoading && <p className="text-sm text-muted-foreground">{t("state_loading")}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(data ?? []).map((s) => (
          <Link key={s.id} to="/live/$id" params={{ id: s.id }}>
            <Card className="overflow-hidden transition hover:shadow-lg">
              <div className="relative aspect-video w-full bg-muted">
                {s.cover_url ? (
                  <img src={s.cover_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-4xl">🎥</div>
                )}
                <Badge className="absolute left-2 top-2 bg-destructive text-white">
                  {t("live_badge")}
                </Badge>
                <Badge className="absolute right-2 top-2" variant="secondary">
                  {s.category === "medical" ? t("cat_medical") : t("cat_social")}
                </Badge>
              </div>
              <CardContent className="space-y-1 p-3">
                <h3 className="line-clamp-2 font-semibold">{s.title}</h3>
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Users className="h-3 w-3" /> {s.viewer_count} {t("live_viewers")} · 🎁{" "}
                  {s.total_gifts_coins}
                </p>
              </CardContent>
            </Card>
          </Link>
        ))}
        {!isLoading && (data ?? []).length === 0 && (
          <p className="col-span-full text-sm text-muted-foreground">{t("live_none")}</p>
        )}
      </div>
    </div>
  );
}
