import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, ArrowLeft, Download } from "lucide-react";
import { listStorefrontEvents } from "@/lib/storefront-events.functions";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/storefronts_/$id/events")({
  component: EventsPage,
});

type Ev = {
  id: string;
  event_type: string;
  session_id: string;
  order_id: string | null;
  amount_cents: number | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  variant_id: string | null;
  referrer: string | null;
  created_at: string;
};

const TYPES = ["view", "product_view", "add_to_cart", "checkout_start", "purchase"];

function EventsPage() {
  const { t, lang } = useI18n();
  const { id } = useParams({ from: "/_authenticated/storefronts_/$id/events" });
  const list = useServerFn(listStorefrontEvents);
  const [events, setEvents] = useState<Ev[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<string>("all");
  const [utm, setUtm] = useState("");
  const [days, setDays] = useState(7);

  const load = () => {
    setLoading(true);
    list({
      data: {
        storefrontId: id,
        eventType: type === "all" ? undefined : type,
        utmSource: utm || undefined,
        sinceDays: days,
        limit: 200,
      },
    })
      .then((r) => setEvents(r.events as unknown as Ev[]))
      .finally(() => setLoading(false));
  };

  useEffect(load, [type, utm, days]);

  const exportCsv = () => {
    const header = [
      "created_at",
      "event_type",
      "session_id",
      "amount_cents",
      "utm_source",
      "utm_campaign",
      "variant_id",
    ];
    const rows = events.map((e) => [
      e.created_at,
      e.event_type,
      e.session_id,
      e.amount_cents ?? "",
      e.utm_source ?? "",
      e.utm_campaign ?? "",
      e.variant_id ?? "",
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `storefront-events-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container mx-auto max-w-6xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("se_title")}</h1>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/storefronts/$id/edit" params={{ id }}>
              <ArrowLeft className="h-4 w-4" /> {t("back")}
            </Link>
          </Button>
          <Button size="sm" variant="outline" onClick={exportCsv} disabled={!events.length}>
            <Download className="h-4 w-4" /> CSV
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <div>
            <label className="text-xs text-muted-foreground">{t("type")}</label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger aria-label={t("type")} className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("all")}</SelectItem>
                {TYPES.map((ty) => (
                  <SelectItem key={ty} value={ty}>
                    {ty}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-xs text-muted-foreground">UTM source</label>
            <Input
              aria-label="UTM source"
              className="w-40"
              value={utm}
              onChange={(e) => setUtm(e.target.value)}
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">{t("se_period")}</label>
            <Input
              aria-label={t("se_period")}
              className="w-24"
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => setDays(Math.max(1, Math.min(365, Number(e.target.value) || 7)))}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center">
              <Loader2 className="mx-auto h-6 w-6 animate-spin" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("type")}</TableHead>
                  <TableHead>{t("se_session")}</TableHead>
                  <TableHead>{t("amount")}</TableHead>
                  <TableHead>UTM source</TableHead>
                  <TableHead>{t("se_campaign")}</TableHead>
                  <TableHead>{t("se_variant")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs">{formatDateTime(e.created_at, lang)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {e.event_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{e.session_id.slice(0, 8)}…</TableCell>
                    <TableCell>
                      {e.amount_cents != null ? `${(e.amount_cents / 100).toFixed(2)}` : "—"}
                    </TableCell>
                    <TableCell className="text-xs">{e.utm_source ?? "—"}</TableCell>
                    <TableCell className="text-xs">{e.utm_campaign ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {e.variant_id ? e.variant_id.slice(0, 8) + "…" : "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {events.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                      {t("se_none")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
