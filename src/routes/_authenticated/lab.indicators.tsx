import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Gauge, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LabPicker } from "@/components/lab/LabPicker";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { fmt, useI18n } from "@/lib/i18n";
import { computeIndicators, type IndSample } from "@/lib/lab/indicators";

export const Route = createFileRoute("/_authenticated/lab/indicators")({
  component: IndicatorsPage,
});

const PERIODS = [7, 30, 90] as const;

// Supabase caps `in` filters by URL length: ids go in batches.
async function inBatches<T>(
  ids: string[],
  run: (chunk: string[]) => PromiseLike<{ data: T[] | null }>,
) {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await run(ids.slice(i, i + 150));
    out.push(...(data ?? []));
  }
  return out;
}

function IndicatorsPage() {
  const { t } = useI18n();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const labId = current?.id;
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);

  const { data: ind, isLoading } = useQuery({
    queryKey: ["lab-indicators", labId, days],
    enabled: !!labId,
    queryFn: async () => {
      const since = new Date(Date.now() - days * 86_400_000).toISOString();
      const [{ data: samples }, { data: tests }, { data: alerts }, { data: qc }] =
        await Promise.all([
          supabase
            .from("lab_samples")
            .select("id,collected_at,received_at,validated_at,urgency,status")
            .eq("clinic_id", labId!)
            .gte("collected_at", since)
            .limit(5000),
          supabase.from("lab_tests").select("id,turnaround_hours").eq("clinic_id", labId!),
          supabase
            .from("lab_critical_alerts")
            .select("created_at,called_at")
            .eq("clinic_id", labId!)
            .gte("created_at", since),
          supabase
            .from("lab_qc_results")
            .select("status")
            .eq("clinic_id", labId!)
            .gte("measured_at", since),
        ]);
      const ids = (samples ?? []).map((s) => s.id);
      const [requested, results] = await Promise.all([
        inBatches<{ sample_id: string; test_id: string }>(ids, (chunk) =>
          supabase.from("lab_sample_tests").select("sample_id,test_id").in("sample_id", chunk),
        ),
        inBatches<{ autoverified: boolean }>(ids, (chunk) =>
          supabase
            .from("lab_results")
            .select("autoverified")
            .in("sample_id", chunk)
            .neq("status", "cancelled"),
        ),
      ]);
      return computeIndicators({
        samples: (samples ?? []) as IndSample[],
        requested,
        tests: tests ?? [],
        alerts: alerts ?? [],
        qc: qc ?? [],
        results,
      });
    },
  });

  const show = (v: number | null, unit: string) => (v === null ? "—" : `${v} ${unit}`);
  const cards: { label: string; value: string; hint?: string }[] = ind
    ? [
        {
          label: t("ind_samples"),
          value: String(ind.samples),
          hint: fmt(t("ind_validated"), { n: ind.validated }),
        },
        {
          label: t("ind_tat_median"),
          value: show(ind.tatMedianH, t("ind_h")),
          hint: t("ind_tat_hint"),
        },
        { label: t("ind_tat_p90"), value: show(ind.tatP90H, t("ind_h")) },
        { label: t("ind_tat_urgent"), value: show(ind.urgentTatMedianH, t("ind_h")) },
        {
          label: t("ind_within"),
          value: show(ind.withinTarget, "%"),
          hint: fmt(t("ind_within_hint"), { n: ind.withTarget }),
        },
        { label: t("ind_rejected"), value: show(ind.rejectedRate, "%") },
        {
          label: t("ind_critical"),
          value: String(ind.critical),
          hint:
            ind.critical > 0
              ? fmt(t("ind_critical_hint"), {
                  rate: ind.criticalCalledRate ?? 0,
                  min: ind.criticalCallMedianMin ?? "—",
                })
              : undefined,
        },
        { label: t("ind_qc_rejected"), value: show(ind.qcRejectedRate, "%") },
        { label: t("ind_autoverified"), value: show(ind.autoverifiedRate, "%") },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Gauge className="size-6 text-primary" /> {t("nav_lab_indicators")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("ind_page_desc")}</p>
      </div>
      <div className="flex flex-wrap gap-4">
        <LabPicker labs={labs} current={current} onChange={setCurrent} />
        <div className="w-48 space-y-1">
          <Label htmlFor="ind-period">{t("ind_period")}</Label>
          <Select value={String(days)} onValueChange={(v) => setDays(Number(v) as typeof days)}>
            <SelectTrigger id="ind-period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((p) => (
                <SelectItem key={p} value={String(p)}>
                  {fmt(t("ind_days"), { n: p })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {labsLoading || isLoading ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !current ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("lis_no_lab")}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <Card key={c.label}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {c.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  <bdi>{c.value}</bdi>
                </p>
                {c.hint && <p className="text-xs text-muted-foreground">{c.hint}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
