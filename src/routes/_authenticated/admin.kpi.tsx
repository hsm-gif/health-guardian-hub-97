import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getKpiSeries } from "@/lib/kpi.functions";
import { Card } from "@/components/ui/card";
import { formatCurrency } from "@/lib/format";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/kpi")({ component: KpiPage });

function KpiPage() {
  const { t, lang } = useI18n();
  const fetchKpi = useServerFn(getKpiSeries);
  const { data } = useQuery({ queryKey: ["kpi"], queryFn: () => fetchKpi() });
  const rows = data ?? [];
  const last = rows[rows.length - 1] as any;
  return (
    <div className="container mx-auto py-6 space-y-4">
      <h1 className="text-2xl font-semibold">{t("adm_tile_kpi")}</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">MRR</div>
          <div className="text-2xl font-bold">
            {formatCurrency((last?.mrr_cents ?? 0) / 100, "DZD", lang)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">ARR</div>
          <div className="text-2xl font-bold">
            {formatCurrency((last?.arr_cents ?? 0) / 100, "DZD", lang)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">DAU</div>
          <div className="text-2xl font-bold">{last?.dau ?? 0}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-muted-foreground">{t("kpi_churn")}</div>
          <div className="text-2xl font-bold">{((last?.churn_rate ?? 0) * 100).toFixed(1)}%</div>
        </Card>
      </div>
      <Card className="p-4">
        <div className="text-sm text-muted-foreground mb-2">{t("kpi_last_90")}</div>
        <div className="text-xs">
          {fmt(t("kpi_collected"), { count: rows.length })} <code>kpi_daily</code>.
        </div>
      </Card>
    </div>
  );
}
