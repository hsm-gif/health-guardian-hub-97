import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { LoadMore } from "@/components/common/LoadMore";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Loader2, FileText, Check, X, Truck, RotateCcw } from "lucide-react";
import {
  listOrdersForOwner,
  ownerDecideOrder,
  getProofSignedUrl,
} from "@/lib/storefronts.functions";
import { useI18n, errorText } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/storefronts_/orders")({
  component: OrdersPage,
});

type Row = Awaited<ReturnType<typeof listOrdersForOwner>>["orders"][number];

const colors: Record<string, string> = {
  pending: "bg-warning",
  confirmed: "bg-info",
  paid: "bg-success",
  fulfilled: "bg-success",
  cancelled: "bg-destructive",
  refunded: "bg-muted-foreground",
};

function OrdersPage() {
  const { lang, t } = useI18n();
  const list = useServerFn(listOrdersForOwner);
  const decide = useServerFn(ownerDecideOrder);
  const proof = useServerFn(getProofSignedUrl);
  const [orders, setOrders] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const refresh = () => {
    setLoading(true);
    list({ data: { page: 0 } })
      .then((r) => {
        setOrders(r.orders as Row[]);
        setTotal(r.total);
        setPage(0);
      })
      .finally(() => setLoading(false));
  };
  useEffect(refresh, []);

  const loadMore = () => {
    setLoadingMore(true);
    list({ data: { page: page + 1 } })
      .then((r) => {
        setOrders((prev) => [...prev, ...(r.orders as Row[])]);
        setTotal(r.total);
        setPage(page + 1);
      })
      .catch((e) => toast.error(errorText(e, t)))
      .finally(() => setLoadingMore(false));
  };

  const act = async (id: string, d: "confirm" | "mark_paid" | "fulfill" | "cancel" | "refund") => {
    try {
      await decide({ data: { order_id: id, decision: d } });
      toast.success(t("so_updated"));
      refresh();
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  const viewProof = async (id: string) => {
    try {
      const { url } = await proof({ data: { order_id: id } });
      if (url) window.open(url, "_blank");
      else toast.error(t("so_no_proof"));
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  if (loading)
    return (
      <div className="container mx-auto py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );

  return (
    <div className="container mx-auto max-w-4xl space-y-3 p-4">
      <h1 className="text-2xl font-bold">{t("nav_orders_received")}</h1>
      {orders.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {t("sh_no_orders")}
          </CardContent>
        </Card>
      )}
      {orders.map((o) => {
        const sf = (o as Row & { storefronts?: { title?: string; kind?: string } }).storefronts;
        return (
          <Card key={o.id}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle className="text-base">{sf?.title ?? t("common_shop")}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(o.created_at, lang)}
                </p>
              </div>
              <Badge className={colors[o.status] || "bg-muted-foreground"}>
                {statusLabel(t, o.status)}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-muted-foreground">{t("so_customer")}</span> {o.buyer_name}
                </div>
                <div>
                  <span className="text-muted-foreground">{t("so_phone")}</span> {o.buyer_phone}
                </div>
                <div>
                  <span className="text-muted-foreground">{t("so_qty")}</span> {o.quantity}
                </div>
                <div>
                  <span className="text-muted-foreground">{t("rfqp_total")}</span>{" "}
                  <span className="font-semibold">
                    {(Number(o.total_cents) / 100).toLocaleString()} {o.currency}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">{t("common_payment_label")}</span>{" "}
                  {o.payment_method}
                </div>
                {o.scheduled_at && (
                  <div>
                    <span className="text-muted-foreground">{t("common_appointment_label")}</span>{" "}
                    {formatDateTime(o.scheduled_at, lang)}
                  </div>
                )}
              </div>
              {o.delivery_address && (
                <div className="text-xs text-muted-foreground">
                  {t("ui_delivery")} {o.delivery_address}
                </div>
              )}
              {o.notes && <div className="text-xs italic">"{o.notes}"</div>}

              <div className="flex flex-wrap gap-2 pt-2">
                {o.payment_proof_path && (
                  <Button size="sm" variant="outline" onClick={() => viewProof(o.id)}>
                    <FileText className="h-4 w-4" /> {t("so_proof")}
                  </Button>
                )}
                {o.status === "pending" && (
                  <>
                    <Button size="sm" onClick={() => act(o.id, "confirm")}>
                      <Check className="h-4 w-4" /> {t("common_confirm")}
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => act(o.id, "cancel")}>
                      <X className="h-4 w-4" /> {t("reject")}
                    </Button>
                  </>
                )}
                {o.status === "confirmed" && (
                  <>
                    {o.payment_method !== "on_site" && (
                      <Button size="sm" onClick={() => act(o.id, "mark_paid")}>
                        <Check className="h-4 w-4" /> {t("so_mark_paid")}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => act(o.id, "fulfill")}>
                      <Truck className="h-4 w-4" /> {t("so_fulfil")}
                    </Button>
                  </>
                )}
                {o.status === "paid" && (
                  <Button size="sm" variant="outline" onClick={() => act(o.id, "fulfill")}>
                    <Truck className="h-4 w-4" /> {t("so_fulfil")}
                  </Button>
                )}
                {(o.status === "paid" || o.status === "fulfilled") && (
                  <Button size="sm" variant="ghost" onClick={() => act(o.id, "refund")}>
                    <RotateCcw className="h-4 w-4" /> {t("so_refund")}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
      <LoadMore
        shown={orders.length}
        total={total}
        hasMore={total != null && orders.length < total}
        loading={loadingMore}
        onMore={loadMore}
      />
    </div>
  );
}
