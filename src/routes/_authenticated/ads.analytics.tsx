import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/ads/analytics")({
  component: AdsAnalyticsPage,
});

type Row = { event_type: string; count: number };

function AdsAnalyticsPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("ad_events").select("event_type").limit(1000);
      const agg = new Map<string, number>();
      (data ?? []).forEach((r: any) => agg.set(r.event_type, (agg.get(r.event_type) ?? 0) + 1));
      setRows(Array.from(agg.entries()).map(([event_type, count]) => ({ event_type, count })));
      setLoading(false);
    })();
  }, []);

  return (
    <div className="container mx-auto py-6 space-y-4 max-w-4xl">
      <h1 className="text-2xl font-semibold">{t("ads_analytics_title")}</h1>
      {loading ? (
        <p className="text-sm text-muted-foreground">{t("state_loading")}</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {rows.length === 0 && (
            <Card className="p-4 col-span-full text-sm text-muted-foreground">{t("ma_empty")}</Card>
          )}
          {rows.map((r) => (
            <Card key={r.event_type} className="p-4">
              <div className="text-xs text-muted-foreground uppercase">{r.event_type}</div>
              <div className="text-2xl font-bold">{r.count}</div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
