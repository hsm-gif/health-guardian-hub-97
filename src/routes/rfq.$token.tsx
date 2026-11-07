import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Send } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { CURRENCY_OPTIONS } from "@/hooks/use-distinct-values";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/rfq/$token")({
  component: SupplierRFQPortal,
});

function SupplierRFQPortal() {
  const { t, lang } = useI18n();
  const { token } = Route.useParams();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any | null>(null);
  const [prices, setPrices] = useState<
    Record<string, { unit_price: number; lead_time_days: number }>
  >({});
  const [meta, setMeta] = useState({
    currency: "DZD",
    valid_until: "",
    delivery_days: 7,
    notes: "",
  });
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/public/rfq/${token}`);
      if (!res.ok) {
        toast.error(t("rfqp_invalid"));
        setLoading(false);
        return;
      }
      const json = await res.json();
      setData(json);
      setMeta((m) => ({ ...m, currency: json.rfq.currency }));
      setLoading(false);
    })();
  }, [token]);

  const total = Object.entries(prices).reduce((sum, [itemId, p]) => {
    const item = data?.items.find((i: any) => i.id === itemId);
    return sum + (p.unit_price || 0) * Number(item?.quantity ?? 0);
  }, 0);

  const submit = async () => {
    if (!data) return;
    const items = data.items
      .map((i: any) => ({
        rfq_item_id: i.id,
        unit_price: prices[i.id]?.unit_price ?? 0,
        line_total: (prices[i.id]?.unit_price ?? 0) * Number(i.quantity),
        lead_time_days: prices[i.id]?.lead_time_days ?? null,
      }))
      .filter((i: any) => i.unit_price > 0);
    if (!items.length) {
      toast.error(t("rfqp_price_required"));
      return;
    }
    const res = await fetch(`/api/public/rfq/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        total,
        currency: meta.currency,
        valid_until: meta.valid_until || null,
        delivery_days: meta.delivery_days,
        notes: meta.notes || null,
        items,
      }),
    });
    if (!res.ok) {
      toast.error(await res.text());
      return;
    }
    setSubmitted(true);
    toast.success(t("rfqp_sent"));
  };

  if (loading)
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  if (!data) return <div className="p-8 text-center">{t("rfqp_closed")}</div>;
  if (submitted)
    return (
      <div className="max-w-lg mx-auto mt-20 text-center">
        <h1 className="text-2xl font-bold">{t("rfqp_thanks")}</h1>
        <p className="text-muted-foreground">{t("rfqp_transmitted")}</p>
      </div>
    );

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{data.rfq.title}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {data.rfq.rfq_number} · {t("rfqp_for")} {data.supplier?.name}
          </p>
          {data.rfq.deadline && (
            <p className="text-sm">
              {t("rfqp_deadline")} <strong>{formatDateTime(data.rfq.deadline, lang)}</strong>
            </p>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {data.rfq.notes && <p className="text-sm whitespace-pre-wrap">{data.rfq.notes}</p>}
          <div className="space-y-2">
            {data.items.map((it: any) => (
              <div key={it.id} className="grid grid-cols-12 gap-2 items-center border-b py-2">
                <div className="col-span-5">
                  <div className="font-medium">{it.name}</div>
                  <div className="text-xs text-muted-foreground">{it.sku ?? ""}</div>
                </div>
                <div className="col-span-2 text-sm">
                  {it.quantity} {it.unit}
                </div>
                <div className="col-span-3">
                  <Label className="text-xs">{t("unit_price")}</Label>
                  <Input
                    aria-label={t("unit_price")}
                    type="number"
                    min={0}
                    step="0.01"
                    value={prices[it.id]?.unit_price ?? ""}
                    onChange={(e) =>
                      setPrices({
                        ...prices,
                        [it.id]: {
                          unit_price: Number(e.target.value),
                          lead_time_days: prices[it.id]?.lead_time_days ?? 0,
                        },
                      })
                    }
                  />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs">{t("rfqp_lead_days")}</Label>
                  <Input
                    aria-label={t("rfqp_lead_days")}
                    type="number"
                    min={0}
                    value={prices[it.id]?.lead_time_days ?? ""}
                    onChange={(e) =>
                      setPrices({
                        ...prices,
                        [it.id]: {
                          unit_price: prices[it.id]?.unit_price ?? 0,
                          lead_time_days: Number(e.target.value),
                        },
                      })
                    }
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{t("currency")}</Label>
              <SmartCombobox
                value={meta.currency}
                onChange={(v) => setMeta({ ...meta, currency: v })}
                options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                allowFreeText={false}
              />
            </div>
            <div>
              <Label>{t("cps_valid_until")}</Label>
              <Input
                aria-label={t("cps_valid_until")}
                type="date"
                value={meta.valid_until}
                onChange={(e) => setMeta({ ...meta, valid_until: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("rfqp_global_lead")}</Label>
              <Input
                aria-label={t("rfqp_global_lead")}
                type="number"
                min={0}
                value={meta.delivery_days}
                onChange={(e) => setMeta({ ...meta, delivery_days: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <Label>{t("notes")}</Label>
            <Textarea
              aria-label={t("notes")}
              value={meta.notes}
              onChange={(e) => setMeta({ ...meta, notes: e.target.value })}
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <div className="text-lg font-bold">
              {t("rfqp_total")} {total.toFixed(2)} {meta.currency}
            </div>
            <Button onClick={submit}>
              <Send className="h-4 w-4 me-1" />
              {t("rfqp_send")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
