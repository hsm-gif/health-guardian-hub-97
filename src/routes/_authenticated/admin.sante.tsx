import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Database,
  FlaskConical,
  MessagesSquare,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { fmt, useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

// Platform health (docs/PLAN-PERFECTIONNEMENT.md, P3 / E1): counts and dates
// only (platform_health(), migration 20261107150000), and the recent errors
// of error_events, already cleaned of personal data. Platform admin only.
export const Route = createFileRoute("/_authenticated/admin/sante")({
  component: AdminHealthPage,
});

type Health = {
  checked_at: string;
  database: { version: string; migrations: number | null; size_mb: number };
  errors: { last_24h: number; client_24h: number; server_24h: number; last_7d: number };
  cron: {
    name: string;
    schedule: string;
    active: boolean;
    last_status: string | null;
    last_start: string | null;
  }[];
  lab: {
    analyzers_active: number;
    analyzers_silent_24h: number;
    messages_24h: number;
    message_errors_24h: number;
    print_agents_active: number;
    print_agents_silent_24h: number;
  };
  sms: { sent_24h: number; simulated_24h: number; failed_24h: number };
  reviews: { verifications_pending: number };
};

type ErrorGroup = {
  fingerprint: string;
  source: string;
  route: string;
  message: string;
  count: number;
  last: string;
};

function Figure({
  label,
  value,
  warn,
}: {
  label: string;
  value: number | string | null;
  warn?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={warn ? "font-semibold text-destructive" : "font-semibold"}>
        {value ?? "—"}
      </span>
    </div>
  );
}

function AdminHealthPage() {
  const { t } = useI18n();
  const health = useQuery({
    queryKey: ["platform-health"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("platform_health");
      if (error) throw new Error(error.message);
      return data as unknown as Health;
    },
  });
  const errors = useQuery({
    queryKey: ["platform-health-errors"],
    queryFn: async () => {
      const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
      const { data, error } = await supabase
        .from("error_events")
        .select("fingerprint, source, route, message, occurred_at")
        .gte("occurred_at", since)
        .order("occurred_at", { ascending: false })
        .limit(500);
      if (error) throw new Error(error.message);
      const groups: Record<string, ErrorGroup> = {};
      for (const e of data ?? []) {
        const g = (groups[e.fingerprint] ??= {
          fingerprint: e.fingerprint,
          source: e.source,
          route: e.route,
          message: e.message,
          count: 0,
          last: e.occurred_at,
        });
        g.count++;
      }
      return Object.values(groups)
        .sort((a, b) => b.count - a.count)
        .slice(0, 30);
    },
  });

  if (health.isLoading) return <LoadingState />;
  if (health.isError || !health.data) return <ErrorState onRetry={() => void health.refetch()} />;
  const h = health.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Activity className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{t("nav_health")}</h1>
            <p className="text-sm text-muted-foreground">{t("health_desc")}</p>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => {
            void health.refetch();
            void errors.refetch();
          }}
        >
          <RefreshCw className="me-2 h-4 w-4" />
          {t("health_refresh")}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("health_checked_at")} {formatDateTime(h.checked_at)}
      </p>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Database className="h-4 w-4" /> {t("health_database")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Figure label={t("health_db_version")} value={h.database.version} />
            <Figure label={t("health_migrations")} value={h.database.migrations} />
            <Figure
              label={t("health_db_size")}
              value={fmt(t("health_size_mb"), { n: h.database.size_mb })}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4" /> {t("health_errors")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Figure
              label={t("health_errors_24h")}
              value={h.errors.last_24h}
              warn={h.errors.last_24h > 0}
            />
            <Figure label={t("health_client")} value={h.errors.client_24h} />
            <Figure label={t("health_server")} value={h.errors.server_24h} />
            <Figure label={t("health_errors_7d")} value={h.errors.last_7d} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <FlaskConical className="h-4 w-4" /> {t("health_lab")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Figure label={t("health_analyzers_active")} value={h.lab.analyzers_active} />
            <Figure
              label={t("health_analyzers_silent")}
              value={h.lab.analyzers_silent_24h}
              warn={h.lab.analyzers_silent_24h > 0}
            />
            <Figure label={t("health_lab_messages")} value={h.lab.messages_24h} />
            <Figure
              label={t("health_lab_message_errors")}
              value={h.lab.message_errors_24h}
              warn={h.lab.message_errors_24h > 0}
            />
            <Figure
              label={t("health_print_agents_silent")}
              value={h.lab.print_agents_silent_24h}
              warn={h.lab.print_agents_silent_24h > 0}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <MessagesSquare className="h-4 w-4" /> {t("health_sms")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Figure label={t("health_sms_sent")} value={h.sms.sent_24h} />
            <Figure label={t("health_sms_simulated")} value={h.sms.simulated_24h} />
            <Figure
              label={t("health_sms_failed")}
              value={h.sms.failed_24h}
              warn={h.sms.failed_24h > 0}
            />
            <Figure label={t("health_reviews_pending")} value={h.reviews.verifications_pending} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t("health_cron")}</CardTitle>
        </CardHeader>
        <CardContent>
          {h.cron.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("health_cron_none")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-start text-muted-foreground">
                  <tr>
                    <th className="py-2 text-start font-medium">{t("health_job")}</th>
                    <th className="py-2 text-start font-medium">{t("health_schedule")}</th>
                    <th className="py-2 text-start font-medium">{t("health_last_run")}</th>
                  </tr>
                </thead>
                <tbody>
                  {h.cron.map((j) => (
                    <tr key={j.name} className="border-t">
                      <td className="py-2 font-medium">{j.name}</td>
                      <td className="py-2 font-mono text-xs">{j.schedule}</td>
                      <td className="py-2">
                        {j.last_start ? (
                          <span className="flex items-center gap-2">
                            <Badge
                              variant={j.last_status === "failed" ? "destructive" : "secondary"}
                            >
                              {j.last_status ?? "—"}
                            </Badge>
                            {formatDateTime(j.last_start)}
                          </span>
                        ) : (
                          t("health_never_run")
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t("health_recent_errors")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {errors.isLoading ? (
            <LoadingState />
          ) : !errors.data?.length ? (
            <p className="text-sm text-muted-foreground">{t("health_no_errors")}</p>
          ) : (
            errors.data.map((g) => (
              <div key={g.fingerprint} className="rounded-lg border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={g.source === "server" ? "destructive" : "secondary"}>
                    {g.source === "server" ? t("health_server") : t("health_client")}
                  </Badge>
                  <span className="font-mono text-xs">{g.route || "/"}</span>
                  <span className="ms-auto text-xs text-muted-foreground">
                    {g.count} × · {formatDateTime(g.last)}
                  </span>
                </div>
                <p className="mt-1 break-words">{g.message}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
