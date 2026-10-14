import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FileText, Loader2, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/suppliers/orders")({
  component: PurchaseOrdersList,
});

type Order = {
  id: string;
  order_number: string;
  supplier_id: string;
  status: string;
  total: number;
  currency: string;
  expected_at: string | null;
  created_at: string;
  notes: string | null;
};
type Item = {
  id: string;
  order_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

function PurchaseOrdersList() {
  const { t } = useI18n();
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [suppliers, setSuppliers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data: o } = await supabase
      .from("purchase_orders")
      .select("*")
      .order("created_at", { ascending: false });
    const orderList = (o ?? []) as Order[];
    setOrders(orderList);
    const ids = orderList.map((x) => x.id);
    const supIds = [...new Set(orderList.map((x) => x.supplier_id))];
    const [{ data: it }, { data: sp }] = await Promise.all([
      ids.length
        ? supabase.from("purchase_order_items").select("*").in("order_id", ids)
        : Promise.resolve({ data: [] as Item[] }),
      supIds.length
        ? supabase.from("suppliers").select("id,name").in("id", supIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    ]);
    setItems((it ?? []) as Item[]);
    setSuppliers(
      Object.fromEntries(((sp ?? []) as { id: string; name: string }[]).map((s) => [s.id, s.name])),
    );
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <FileText className="h-6 w-6 text-primary" /> {t("purchase_orders")}
        </h1>
        <Button asChild size="sm">
          <Link to="/suppliers">
            <Truck className="h-4 w-4" /> {t("supplier_catalog")}
          </Link>
        </Button>
      </div>

      {loading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : orders.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{t("no_orders")}</p>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const oi = items.filter((i) => i.order_id === o.id);
            return (
              <Card key={o.id}>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="text-base">
                    <span className="font-mono text-xs">{o.order_number}</span>
                    <span className="ms-3 text-muted-foreground">
                      {suppliers[o.supplier_id] ?? "—"}
                    </span>
                  </CardTitle>
                  <div className="flex items-center gap-3">
                    <Badge
                      variant={
                        o.status === "received"
                          ? "default"
                          : o.status === "cancelled"
                            ? "destructive"
                            : "secondary"
                      }
                    >
                      {statusLabel(t, o.status)}
                    </Badge>
                    <span className="font-semibold">
                      {Number(o.total).toFixed(2)} {o.currency}
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("product")}</TableHead>
                        <TableHead>{t("quantity")}</TableHead>
                        <TableHead>{t("unit_price")}</TableHead>
                        <TableHead className="text-end">{t("total")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {oi.map((i) => (
                        <TableRow key={i.id}>
                          <TableCell>{i.product_name}</TableCell>
                          <TableCell>{i.quantity}</TableCell>
                          <TableCell>{Number(i.unit_price).toFixed(2)}</TableCell>
                          <TableCell className="text-end">
                            {Number(i.line_total).toFixed(2)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {o.expected_at && (
                    <div className="mt-2 text-xs text-muted-foreground">
                      {t("expected_at")}: {o.expected_at}
                    </div>
                  )}
                  {o.notes && (
                    <div className="mt-1 text-xs text-muted-foreground">{o.notes}</div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
