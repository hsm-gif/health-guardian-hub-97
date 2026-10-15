import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Package } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/my-orders")({
  component: MyOrdersPage,
});

type Order = {
  id: string;
  order_number: string;
  total: number;
  currency: string;
  status: string;
  created_at: string;
  shipping_address: string;
  items?: { product_name: string; quantity: number; unit_price: number }[];
};

const statusColor: Record<string, string> = {
  pending: "bg-warning",
  confirmed: "bg-info",
  shipped: "bg-indigo-500",
  delivered: "bg-success",
  cancelled: "bg-destructive",
};

function MyOrdersPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: o } = await supabase
        .from("supplier_orders")
        .select("*")
        .eq("buyer_id", user.id)
        .order("created_at", { ascending: false });
      const orderIds = (o || []).map((x) => x.id);
      const { data: its } = orderIds.length
        ? await supabase.from("supplier_order_items").select("*").in("order_id", orderIds)
        : { data: [] as any[] };
      const map = new Map<string, any[]>();
      (its || []).forEach((it: any) => {
        const arr = map.get(it.order_id) || [];
        arr.push(it);
        map.set(it.order_id, arr);
      });
      setOrders((o || []).map((x: any) => ({ ...x, items: map.get(x.id) || [] })));
      setLoading(false);
    })();
  }, [user]);

  if (loading)
    return (
      <div className="container mx-auto py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );

  return (
    <div className="container mx-auto px-4 py-6 space-y-4 max-w-3xl">
      <h1 className="text-2xl font-bold">{t("nav_my_orders")}</h1>
      {orders.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {t("no_orders")}
          </CardContent>
        </Card>
      )}
      {orders.map((o) => (
        <Card key={o.id}>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-mono">{o.order_number}</CardTitle>
              <p className="text-xs text-muted-foreground">{formatDateTime(o.created_at, lang)}</p>
            </div>
            <Badge className={statusColor[o.status] || "bg-muted-foreground"}>
              {statusLabel(t, o.status)}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {o.items?.map((it, i) => (
              <div key={i} className="flex justify-between text-sm border-b pb-2 last:border-0">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" /> {it.product_name} ×{" "}
                  {it.quantity}
                </div>
                <div className="font-medium">
                  {(Number(it.unit_price) * it.quantity).toLocaleString()} {o.currency}
                </div>
              </div>
            ))}
            <div className="flex justify-between pt-2 font-bold">
              <span>{t("total")}</span>
              <span>
                {Number(o.total).toLocaleString()} {o.currency}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("ui_delivery")} {o.shipping_address}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
