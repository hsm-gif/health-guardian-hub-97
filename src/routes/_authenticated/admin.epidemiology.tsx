import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Bell,
  Pill,
  Plus,
  Send,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DemographicBarChart } from "@/components/epi/DemographicBarChart";
import { MedicationPieChart } from "@/components/epi/MedicationPieChart";
import { SeasonalTrendChart } from "@/components/epi/SeasonalTrendChart";
import { TreatmentFailureChart } from "@/components/epi/TreatmentFailureChart";
import { AlertRuleDialog } from "@/components/epi/AlertRuleDialog";
import {
  acknowledgeAlert,
  deleteAlertRule,
  generateAuthorityReport,
  getDemographicBreakdown,
  getEpiKpis,
  getSeasonalTrend,
  getTopMedications,
  getTreatmentFailures,
  listAlertRules,
  listAlerts,
  listStandardDiseases,
  runAnomalyScan,
} from "@/lib/epidemiology.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/admin/epidemiology")({
  component: EpidemiologyPage,
});

const RANGES = [
  { label: "epi_last_7", value: "7" },
  { label: "epi_last_30", value: "30" },
  { label: "epi_last_90", value: "90" },
];

function rangeToDates(days: number) {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

function EpidemiologyPage() {
  const { t } = useI18n();
  const [rangeDays, setRangeDays] = useState(7);
  const range = useMemo(() => rangeToDates(rangeDays), [rangeDays]);
  const [diseaseId, setDiseaseId] = useState<string>("");
  const qc = useQueryClient();

  const fetchKpis = useServerFn(getEpiKpis);
  const fetchDemographic = useServerFn(getDemographicBreakdown);
  const fetchTopMeds = useServerFn(getTopMedications);
  const fetchTrend = useServerFn(getSeasonalTrend);
  const fetchFailures = useServerFn(getTreatmentFailures);
  const fetchDiseases = useServerFn(listStandardDiseases);
  const fetchAlerts = useServerFn(listAlerts);
  const fetchRules = useServerFn(listAlertRules);
  const ackAlert = useServerFn(acknowledgeAlert);
  const sendReport = useServerFn(generateAuthorityReport);
  const dropRule = useServerFn(deleteAlertRule);
  const scan = useServerFn(runAnomalyScan);

  const kpis = useQuery({
    queryKey: ["epi", "kpis", rangeDays],
    queryFn: () => fetchKpis({ data: range }),
  });
  const demographic = useQuery({
    queryKey: ["epi", "demographic", rangeDays],
    queryFn: () => fetchDemographic({ data: range }),
  });
  const topMeds = useQuery({
    queryKey: ["epi", "top-meds", rangeDays],
    queryFn: () => fetchTopMeds({ data: range }),
  });
  const diseases = useQuery({
    queryKey: ["std-diseases"],
    queryFn: () => fetchDiseases(),
    staleTime: 5 * 60_000,
  });
  const trend = useQuery({
    queryKey: ["epi", "trend", diseaseId],
    queryFn: () => fetchTrend({ data: { diseaseId, weeks: 12 } }),
    enabled: !!diseaseId,
  });
  const failures = useQuery({
    queryKey: ["epi", "failures"],
    queryFn: () => fetchFailures({ data: {} }),
  });
  const alerts = useQuery({
    queryKey: ["epi", "alerts"],
    queryFn: () => fetchAlerts(),
    refetchInterval: 60_000,
  });
  const rules = useQuery({
    queryKey: ["epi", "rules"],
    queryFn: () => fetchRules(),
  });

  const openAlerts = (alerts.data as any[] | undefined)?.filter((a) => a.status === "open") ?? [];
  const heroAlert = openAlerts[0];

  const wow = (() => {
    const k = kpis.data;
    if (!k || !k.previousDiagnoses) return null;
    const delta = ((k.totalDiagnoses - k.previousDiagnoses) / k.previousDiagnoses) * 100;
    return Math.round(delta * 10) / 10;
  })();

  return (
    <div className="container mx-auto space-y-6 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("epi_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("epi_subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={String(rangeDays)} onValueChange={(v) => setRangeDays(Number(v))}>
            <SelectTrigger aria-label={t("ind_period")} className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {t(r.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              const r = await scan({ data: undefined });
              toast.success(fmt(t("epi_scan_done"), { n: r.newAlerts }));
              qc.invalidateQueries({ queryKey: ["epi", "alerts"] });
              qc.invalidateQueries({ queryKey: ["epi", "kpis"] });
            }}
          >
            <Sparkles className="me-2 h-4 w-4" /> {t("epi_run_scan")}
          </Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="relative"
                aria-label={t("a11y_alerts")}
              >
                <Bell className="h-4 w-4" />
                {openAlerts.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                    {openAlerts.length}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0">
              <div className="border-b p-3 text-sm font-semibold">{t("epi_alerts")}</div>
              <div className="max-h-80 overflow-y-auto">
                {openAlerts.length === 0 ? (
                  <div className="p-4 text-sm text-muted-foreground">{t("epi_no_alerts")}</div>
                ) : (
                  openAlerts.map((a) => (
                    <div key={a.id} className="border-b p-3 last:border-0">
                      <p className="text-sm font-medium">{a.disease?.name_fr}</p>
                      <p className="text-xs text-muted-foreground">
                        {fmt(t("epi_cases_n"), { n: a.case_count })} —{" "}
                        {a.pct_change ? `+${a.pct_change}%` : t("epi_new")}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Hero alert banner */}
      {heroAlert && (
        <Card className="border-destructive/40 bg-destructive/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-destructive/10 p-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">
                  {t("epi_anomaly_detected")} {heroAlert.disease?.name_fr}
                </p>
                <p className="text-sm text-muted-foreground">
                  {fmt(t("epi_cases_period"), { n: heroAlert.case_count })} —{" "}
                  {heroAlert.pct_change
                    ? fmt(t("epi_increase_vs_baseline"), { pct: heroAlert.pct_change })
                    : t("epi_new_cluster")}
                  .
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  await ackAlert({ data: { id: heroAlert.id } });
                  qc.invalidateQueries({ queryKey: ["epi", "alerts"] });
                }}
              >
                {t("epi_acknowledge")}
              </Button>
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    const payload = await sendReport({ data: { id: heroAlert.id } });
                    const blob = new Blob([JSON.stringify(payload, null, 2)], {
                      type: "application/json",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `rapport-${heroAlert.id}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast.success(t("epi_report_done"));
                    qc.invalidateQueries({ queryKey: ["epi", "alerts"] });
                  } catch (e) {
                    toast.error(errorText(e, t));
                  }
                }}
              >
                <Send className="me-2 h-4 w-4" />
                {t("epi_send_authority")}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* KPI scorecards */}
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase text-muted-foreground">{t("epi_total_dx")}</div>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-3xl font-bold">{kpis.data?.totalDiagnoses ?? "—"}</div>
          {wow !== null && (
            <div
              className={`mt-1 flex items-center gap-1 text-xs ${
                wow >= 0 ? "text-destructive" : "text-emerald-600"
              }`}
            >
              {wow >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {wow > 0 ? "+" : ""}
              {wow}% {t("epi_vs_previous")}
            </div>
          )}
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase text-muted-foreground">{t("epi_top_med")}</div>
            <Pill className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 truncate text-2xl font-bold">
            {kpis.data?.topMedication?.name ?? "—"}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {kpis.data?.topMedication?.count
              ? `${kpis.data.topMedication.count} prescriptions`
              : t("epi_no_structured")}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="text-xs uppercase text-muted-foreground">{t("epi_open_alerts")}</div>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </div>
          <div className="mt-2 text-3xl font-bold">{kpis.data?.openAlerts ?? 0}</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {kpis.data?.openAlerts ? t("epi_needs_review") : t("epi_nominal")}
          </div>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">{t("epi_dx_demographics")}</h2>
            <Badge variant="outline">{rangeDays} j</Badge>
          </div>
          <DemographicBarChart rows={(demographic.data as any[]) ?? []} />
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">{t("epi_top5_meds")}</h2>
            <Badge variant="outline">{rangeDays} j</Badge>
          </div>
          <MedicationPieChart rows={(topMeds.data as any[]) ?? []} />
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="font-semibold">{t("epi_seasonal")}</h2>
            <Select value={diseaseId} onValueChange={setDiseaseId}>
              <SelectTrigger aria-label={t("epi_choose_disease")} className="w-[260px]">
                <SelectValue placeholder={t("epi_choose_disease")} />
              </SelectTrigger>
              <SelectContent>
                {(diseases.data as any[] | undefined)?.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.icd10_code} — {d.name_fr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {diseaseId ? (
            <SeasonalTrendChart rows={(trend.data as any[]) ?? []} />
          ) : (
            <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
              {t("epi_choose_disease_hint")}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">{t("epi_relapses")}</h2>
            <Badge variant="outline">{fmt(t("ui_days_short"), { n: 180 })}</Badge>
          </div>
          <TreatmentFailureChart rows={(failures.data as any[]) ?? []} />
        </Card>
      </div>

      {/* Alert rules */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-semibold">{t("epi_thresholds")}</h2>
            <p className="text-xs text-muted-foreground">{t("epi_thresholds_desc")}</p>
          </div>
          <AlertRuleDialog
            diseases={(diseases.data as any[]) ?? []}
            trigger={
              <Button size="sm">
                <Plus className="me-2 h-4 w-4" />
                {t("epi_new_rule")}
              </Button>
            }
          />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("disease")}</TableHead>
              <TableHead>{t("epi_window_col")}</TableHead>
              <TableHead>{t("epi_threshold_col")}</TableHead>
              <TableHead>{t("epi_increase")}</TableHead>
              <TableHead>{t("epi_scope")}</TableHead>
              <TableHead>{t("dash_status")}</TableHead>
              <TableHead className="text-end">{t("common_actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(rules.data as any[] | undefined)?.length ? (
              (rules.data as any[]).map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    {r.disease?.icd10_code} — {r.disease?.name_fr}
                  </TableCell>
                  <TableCell>{fmt(t("epi_days"), { n: r.window_days })}</TableCell>
                  <TableCell>≥ {r.min_cases}</TableCell>
                  <TableCell>+{r.pct_spike}%</TableCell>
                  <TableCell>{codeLabel(t, "epi_scope_", r.scope)}</TableCell>
                  <TableCell>
                    <Badge variant={r.active ? "default" : "secondary"}>
                      {r.active ? t("epi_active") : t("epi_inactive")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (!confirm(t("epi_confirm_delete_rule"))) return;
                        await dropRule({ data: { id: r.id } });
                        qc.invalidateQueries({ queryKey: ["epi", "rules"] });
                      }}
                    >
                      {t("delete")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-sm text-muted-foreground">
                  {t("epi_no_rules")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
