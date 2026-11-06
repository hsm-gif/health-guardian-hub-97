import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Calendar, Trash2 } from "lucide-react";
import {
  listMyCalendarLinks,
  startCalendarOAuth,
  disconnectCalendar,
} from "@/lib/calendar-sync.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/settings/calendar")({
  component: CalendarSettings,
});

function CalendarSettings() {
  const { t, lang } = useI18n();
  const fetchList = useServerFn(listMyCalendarLinks);
  const startOAuth = useServerFn(startCalendarOAuth);
  const disconnect = useServerFn(disconnectCalendar);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setRows(await fetchList({}));
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const connect = async (provider: "google" | "microsoft") => {
    try {
      const r = await startOAuth({ data: { provider, redirectTo: window.location.href } });
      if (!r.configured) {
        toast.info(fmt(t("cal_oauth_pending"), { provider }));
        return;
      }
      window.location.href = r.url;
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  return (
    <div className="container mx-auto max-w-3xl py-8 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Calendar className="h-7 w-7 text-primary" /> {t("cal_title")}
        </h1>
        <Button asChild variant="outline">
          <Link to="/dashboard">{t("back")}</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("cal_connect")}</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Button onClick={() => connect("google")}>{t("cal_google")}</Button>
          <Button onClick={() => connect("microsoft")} variant="outline">
            {t("cal_outlook")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("cal_connected")}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("cal_none")}</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center justify-between border rounded-md p-3">
                  <div className="space-y-1">
                    <p className="font-medium capitalize">
                      {r.provider}{" "}
                      <Badge variant="secondary" className="ms-2">
                        {r.account_email ?? t("cal_linked")}
                      </Badge>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {r.last_synced_at
                        ? fmt(t("cal_synced_on"), { date: formatDateTime(r.last_synced_at, lang) })
                        : t("cal_never_synced")}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await disconnect({ data: { id: r.id } });
                      toast.success(t("cal_disconnected"));
                      load();
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
