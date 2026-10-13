import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Package } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { listOrdersForBuyer } from "@/lib/storefronts.functions";

export const Route = createFileRoute("/_authenticated/storefronts_/my-orders")({
  component: BuyerOrdersPage,
});

type Row = Awaited<ReturnType<typeof listOrdersForBuyer>>["orders"][number];

const colors: Record<string, string> = {
  pending: "bg-warning",
  confirmed: "bg-info",
  paid: "bg-success",
  fulfilled: "bg-success",
  cancelled: "bg-destructive",
  refunded: "bg-muted-foreground",
};

function BuyerOrdersPage() {
  const list = useServerFn(listOrdersForBuyer);
  const [orders, setOrders] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    list({})
      .then((r) => setOrders(r.orders as Row[]))
      .finally(() => setLoading(false));
  }, [list]);

  if (loading)
    return (
      <div className="container mx-auto py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );

  return (
    <div className="container mx-auto max-w-3xl space-y-3 p-4">
      <h1 className="text-2xl font-bold">Mes commandes & réservations</h1>
      {orders.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Aucune commande
          </CardContent>
        </Card>
      )}
      {orders.map((o) => {
        const sf = (o as Row & {
          storefronts?: { title?: string; slug?: string; kind?: string; hero_image_url?: string };
        }).storefronts;
        return (
          <Card key={o.id}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div className="flex items-center gap-3">
                {sf?.hero_image_url && (
                  <img
                    src={sf.hero_image_url}
                    alt=""
                    className="h-12 w-12 rounded object-cover"
                  />
                )}
                <div>
                  <CardTitle className="text-base">
                    {sf?.slug ? (
                      <Link to="/p/$slug" params={{ slug: sf.slug }} className="hover:underline">
                        {sf.title}
                      </Link>
                    ) : (
                      sf?.title ?? "Boutique"
                    )}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {new Date(o.created_at).toLocaleString("fr-FR")}
                  </p>
                </div>
              </div>
              <Badge className={colors[o.status] || "bg-muted-foreground"}>{o.status}</Badge>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  Quantité {o.quantity}
                </span>
                <span className="font-semibold">
                  {(Number(o.total_cents) / 100).toLocaleString()} {o.currency}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                Paiement : {o.payment_method}
              </div>
              {o.scheduled_at && (
                <div className="text-xs text-muted-foreground">
                  RDV : {new Date(o.scheduled_at).toLocaleString("fr-FR")}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
