import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Webhook, Trash2, Send } from "lucide-react";
import {
  createWebhookEndpoint,
  listWebhookEndpoints,
  deleteWebhookEndpoint,
  testWebhookEndpoint,
} from "@/lib/webhooks.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/webhooks")({
  component: AdminWebhooks,
});

const EVENTS = [
  "appointment.created",
  "appointment.updated",
  "appointment.cancelled",
  "order.created",
  "order.paid",
  "invoice.issued",
  "patient.created",
] as const;

function AdminWebhooks() {
  const { t } = useI18n();
  const fetchList = useServerFn(listWebhookEndpoints);
  const createFn = useServerFn(createWebhookEndpoint);
  const deleteFn = useServerFn(deleteWebhookEndpoint);
  const testFn = useServerFn(testWebhookEndpoint);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetchList({});
      setRows(r.endpoints);
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const toggle = (e: string) =>
    setEvents((p) => (p.includes(e) ? p.filter((x) => x !== e) : [...p, e]));

  const submit = async () => {
    if (!url || events.length === 0) {
      toast.error(t("whk_required"));
      return;
    }
    setBusy(true);
    try {
      await createFn({ data: { url, events: events } });
      setUrl("");
      setEvents([]);
      toast.success(t("whk_created"));
      load();
    } catch (e) {
      toast.error(errorText(e, t));
    }
    setBusy(false);
  };

  return (
    <div className="container mx-auto max-w-5xl py-8 px-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold flex items-center gap-2">
          <Webhook className="h-7 w-7 text-primary" /> {t("adm_tile_webhooks")}
        </h1>
        <Button asChild variant="outline">
          <Link to="/admin">{t("adm_back")}</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("whk_new")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>URL</Label>
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/webhook"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("whk_events")}</Label>
            <div className="flex flex-wrap gap-2">
              {EVENTS.map((e) => (
                <Badge
                  key={e}
                  variant={events.includes(e) ? "default" : "outline"}
                  onClick={() => toggle(e)}
                  className="cursor-pointer"
                >
                  {e}
                </Badge>
              ))}
            </div>
          </div>
          <Button onClick={submit} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />} {t("common_create")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("whk_endpoints")}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("whk_none")}</p>
          ) : (
            <div className="space-y-2">
              {rows.map((r) => (
                <div key={r.id} className="flex items-center justify-between border rounded-md p-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="font-medium truncate">{r.url}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmt(t("whk_events_line"), { events: (r.events ?? []).join(", ") })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("whk_secret")} <code className="text-xs">{r.secret?.slice(0, 16)}…</code>
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await testFn({ data: { id: r.id } });
                        toast.success(t("whk_test_sent"));
                      }}
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await deleteFn({ data: { id: r.id } });
                        toast.success(t("deleted"));
                        load();
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
