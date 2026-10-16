import { createFileRoute, Link } from "@tanstack/react-router";
import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { TestTube, FileText, Truck, Plus, Printer, AlertTriangle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/lab/")({
  component: LabHome,
});

function LabHome() {
  const { t } = useI18n();
  const { user } = useAuth();

  const { data: stats } = useQuery({
    queryKey: ["lab-stats", user?.id],
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const [{ count: today }, { count: pending }, { count: urgent }, { count: unpaid }] =
        await Promise.all([
          supabase
            .from("lab_samples")
            .select("id", { count: "exact", head: true })
            .gte("collected_at", start.toISOString()),
          supabase
            .from("lab_samples")
            .select("id", { count: "exact", head: true })
            .in("status", ["collected", "received", "in_progress", "analyzed"]),
          supabase
            .from("lab_samples")
            .select("id", { count: "exact", head: true })
            .eq("urgency", "urgent")
            .not("status", "in", "(validated,rejected)"),
          supabase
            .from("invoices")
            .select("id", { count: "exact", head: true })
            .neq("status", "paid"),
        ]);
      return {
        today: today ?? 0,
        pending: pending ?? 0,
        urgent: urgent ?? 0,
        unpaid: unpaid ?? 0,
      };
    },
  });

  const { data: recent = [] } = useQuery({
    queryKey: ["lab-recent"],
    queryFn: async () => {
      const { data } = await supabase
        .from("lab_samples")
        .select("id, sample_code, patient_name, test_type, status, urgency, collected_at")
        .order("collected_at", { ascending: false })
        .limit(5);
      return data ?? [];
    },
  });

  const tiles = [
    {
      to: "/lab/samples",
      label: t("lab_tile_samples"),
      icon: TestTube,
      color: "from-primary/15 to-primary/5",
    },
    {
      to: "/lab/samples",
      label: t("lab_tile_labels"),
      icon: Printer,
      color: "from-accent/15 to-accent/5",
    },
    {
      to: "/lab/invoices",
      label: t("lab_tile_invoices"),
      icon: FileText,
      color: "from-secondary/30 to-secondary/10",
    },
    {
      to: "/suppliers",
      label: t("lab_tile_suppliers"),
      icon: Truck,
      color: "from-muted to-muted/40",
    },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <TestTube className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("lab_home_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("lab_home_subtitle")}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label={t("lab_today")} value={stats?.today ?? 0} icon={Plus} />
        <Kpi label={t("st_in_progress")} value={stats?.pending ?? 0} icon={TestTube} />
        <Kpi
          label={t("lab_urgent_plural")}
          value={stats?.urgent ?? 0}
          icon={AlertTriangle}
          accent
        />
        <Kpi label={t("lab_unpaid_invoices")} value={stats?.unpaid ?? 0} icon={FileText} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((tile) => (
          <Link key={tile.label} to={tile.to} className="group">
            <Card className="h-full transition hover:-translate-y-0.5 hover:shadow-md">
              <CardContent
                className={`flex flex-col gap-3 rounded-lg bg-gradient-to-br ${tile.color} p-5`}
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-background/80 text-primary">
                  <tile.icon className="h-5 w-5" />
                </div>
                <h2 className="font-semibold">{tile.label}</h2>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="p-5">
          <h2 className="mb-3 font-semibold">{t("lab_recent_samples")}</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("lab_no_recent")}</p>
          ) : (
            <ul className="divide-y">
              {recent.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {s.sample_code} — {s.patient_name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {codeLabel(t, "lab_tt_", s.test_type)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {s.urgency === "urgent" && <Badge variant="destructive">{t("urgent")}</Badge>}
                    <Badge variant="secondary">{t(`lab_st_${s.status}`)}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Kpi({
  label,
  value,
  icon: Icon,
  accent,
}: {
  label: string;
  value: number;
  icon: ComponentType<{ className?: string }>;
  accent?: boolean;
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div
          className={`rounded-lg p-2 ${accent ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
