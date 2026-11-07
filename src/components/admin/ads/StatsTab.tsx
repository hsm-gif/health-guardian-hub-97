import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";

// ============ Stats Tab ============
export function StatsTab() {
  const { t } = useI18n();
  const [stats, setStats] = useState({
    impressions: 0,
    clicks: 0,
    ctr: 0,
    activeAds: 0,
    activeSponsored: 0,
    pendingSponsored: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ count: imp }, { count: clk }, { count: aa }, { count: as }, { count: ps }] =
        await Promise.all([
          supabase.from("ad_impressions").select("*", { count: "exact", head: true }),
          supabase.from("ad_clicks").select("*", { count: "exact", head: true }),
          supabase
            .from("platform_ads")
            .select("*", { count: "exact", head: true })
            .eq("active", true),
          supabase
            .from("sponsored_posts")
            .select("*", { count: "exact", head: true })
            .eq("status", "active"),
          supabase
            .from("sponsored_posts")
            .select("*", { count: "exact", head: true })
            .in("status", ["pending_review", "pending_payment"]),
        ]);
      setStats({
        impressions: imp ?? 0,
        clicks: clk ?? 0,
        ctr: imp ? Math.round(((clk ?? 0) / imp) * 10000) / 100 : 0,
        activeAds: aa ?? 0,
        activeSponsored: as ?? 0,
        pendingSponsored: ps ?? 0,
      });
      setLoading(false);
    })();
  }, []);

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  const tiles = [
    { label: t("ads_total_views"), value: stats.impressions.toLocaleString() },
    { label: t("ads_clicks_label"), value: stats.clicks.toLocaleString() },
    { label: "CTR", value: `${stats.ctr}%` },
    { label: t("ads_active_ads"), value: stats.activeAds },
    { label: t("ads_active_sponsored"), value: stats.activeSponsored },
    { label: t("status_pending"), value: stats.pendingSponsored },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tiles.map((tile) => (
        <Card key={tile.label}>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{tile.label}</div>
            <div className="mt-1 text-2xl font-bold">{tile.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
