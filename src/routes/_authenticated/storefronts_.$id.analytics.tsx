import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, ArrowLeft } from "lucide-react";
import { getStorefrontAnalytics } from "@/lib/storefront-analytics.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/storefronts_/$id/analytics")({
  component: AnalyticsPage,
});

type Data = Awaited<ReturnType<typeof getStorefrontAnalytics>>;

function AnalyticsPage() {
  const { t } = useI18n();
  const { id } = Route.useParams();
  const fetchFn = useServerFn(getStorefrontAnalytics);
  const [data, setData] = useState<Data | null>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchFn({ data: { storefrontId: id, days } })
      .then(setData)
      .finally(() => setLoading(false));
  }, [id, days, fetchFn]);

  if (loading || !data) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  const { kpi, series, sources } = data;
  const fmt = (n: number) => n.toLocaleString();
  const fmtMoney = (c: number) => `${(c / 100).toLocaleString()} DZD`;
  const pct = (n: number) => `${(n * 100).toFixed(1)} %`;

  return (
    <div className="container mx-auto space-y-6 px-4 py-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/storefronts">
              <ArrowLeft className="h-4 w-4" /> {t("back")}
            </Link>
          </Button>
          <h1 className="text-2xl font-bold">{t("sa_title")}</h1>
        </div>
        <div className="flex gap-2">
          {[7, 30, 90].map((d) => (
            <Button
              key={d}
              size="sm"
              variant={days === d ? "default" : "outline"}
              onClick={() => setDays(d)}
            >
              {d}j
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Kpi label={t("sa_unique_visitors")} value={fmt(kpi.visitors)} />
        <Kpi label={t("sa_conversion")} value={pct(kpi.conversion_rate)} />
        <Kpi label={t("sm_orders_n")} value={fmt(kpi.purchases)} />
        <Kpi label={t("sa_revenue")} value={fmtMoney(kpi.revenue_cents)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("sa_funnel")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <FunnelRow label={t("sa_views")} value={kpi.views} total={kpi.views} />
          <FunnelRow label={t("sa_product_views")} value={kpi.product_views} total={kpi.views} />
          <FunnelRow label={t("sa_add_to_cart")} value={kpi.add_to_carts} total={kpi.views} />
          <FunnelRow label={t("sa_checkout")} value={kpi.checkouts} total={kpi.views} />
          <FunnelRow label={t("sa_purchases")} value={kpi.purchases} total={kpi.views} />
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("sa_daily")}</CardTitle>
          </CardHeader>
          <CardContent>
            {series.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("sa_no_data")}</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-start text-muted-foreground">
                  <tr>
                    <th className="pb-2">{t("sa_day")}</th>
                    <th className="pb-2 text-end">{t("exp_visitors")}</th>
                    <th className="pb-2 text-end">{t("sa_purchases")}</th>
                    <th className="pb-2 text-end">{t("sa_revenue")}</th>
                  </tr>
                </thead>
                <tbody>
                  {series.slice(-14).map((row) => (
                    <tr key={row.day} className="border-t">
                      <td className="py-1.5">{row.day}</td>
                      <td className="py-1.5 text-end">{fmt(row.visitors)}</td>
                      <td className="py-1.5 text-end">{fmt(row.purchases)}</td>
                      <td className="py-1.5 text-end">{fmtMoney(row.revenue_cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("sa_sources")}</CardTitle>
          </CardHeader>
          <CardContent>
            {sources.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("sa_no_source")}</p>
            ) : (
              <ul className="space-y-2">
                {sources.map((s) => (
                  <li key={s.source} className="flex items-center justify-between text-sm">
                    <span className="font-medium">{s.source}</span>
                    <span className="text-muted-foreground">{fmt(s.count)} vues</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="text-xs uppercase text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}

function FunnelRow({ label, value, total }: { label: string; value: number; total: number }) {
  const w = total > 0 ? Math.max(2, (value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-muted-foreground">{value.toLocaleString()}</span>
      </div>
      <div className="h-2 w-full rounded bg-muted">
        <div className="h-full rounded bg-primary" style={{ width: `${w}%` }} />
      </div>
    </div>
  );
}
