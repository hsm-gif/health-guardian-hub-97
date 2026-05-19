import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Store, Package, ShoppingBag, DollarSign, AlertTriangle, ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/shop/")({
  component: ShopHome,
});

function ShopHome() {
  const { user } = useAuth();

  const { data: supplierIds = [] } = useQuery({
    queryKey: ["my-supplier-ids", user?.id],
    queryFn: async () => {
      if (!user) return [] as string[];
      const { data } = await supabase
        .from("suppliers")
        .select("id")
        .eq("owner_id", user.id);
      return (data ?? []).map((s: any) => s.id);
    },
    enabled: !!user,
  });

  const { data: storefront } = useQuery({
    queryKey: ["my-storefront", supplierIds],
    enabled: supplierIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("supplier_storefronts")
        .select("slug, shop_name, active")
        .in("supplier_id", supplierIds)
        .maybeSingle();
      return data;
    },
  });

  const { data: stats } = useQuery({
    queryKey: ["shop-stats", supplierIds],
    enabled: supplierIds.length > 0,
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);

      const [{ count: ordersToday }, { data: monthOrders }, { count: products }, { count: lowStock }] =
        await Promise.all([
          supabase
            .from("supplier_orders")
            .select("id", { count: "exact", head: true })
            .in("supplier_id", supplierIds)
            .gte("created_at", start.toISOString()),
          supabase
            .from("supplier_orders")
            .select("total")
            .in("supplier_id", supplierIds)
            .gte("created_at", monthStart.toISOString())
            .neq("status", "cancelled"),
          supabase
            .from("supplier_products")
            .select("id", { count: "exact", head: true })
            .in("supplier_id", supplierIds)
            .eq("active", true),
          supabase
            .from("supplier_products")
            .select("id", { count: "exact", head: true })
            .in("supplier_id", supplierIds)
            .lte("stock", 5),
        ]);

      const revenue = (monthOrders ?? []).reduce((s: number, o: any) => s + Number(o.total || 0), 0);
      return {
        ordersToday: ordersToday ?? 0,
        revenue,
        products: products ?? 0,
        lowStock: lowStock ?? 0,
      };
    },
  });

  const { data: recent = [] } = useQuery({
    queryKey: ["shop-recent-orders", supplierIds],
    enabled: supplierIds.length > 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("supplier_orders")
        .select("id, order_number, buyer_name, total, currency, status, created_at")
        .in("supplier_id", supplierIds)
        .order("created_at", { ascending: false })
        .limit(5);
      return data ?? [];
    },
  });

  const tiles = [
    { to: "/suppliers/orders", label: "Nouvelles commandes", icon: ShoppingBag, color: "from-primary/15 to-primary/5" },
    { to: "/shop/manage", label: "Gérer mes produits", icon: Package, color: "from-accent/15 to-accent/5" },
    { to: "/shop/manage", label: "Ma boutique", icon: Store, color: "from-secondary/30 to-secondary/10" },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Store className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Espace fournisseur</h1>
            <p className="text-sm text-muted-foreground">Commandes, catalogue, boutique en ligne.</p>
          </div>
        </div>
        {storefront?.slug && (
          <Link
            to="/shop/$slug"
            params={{ slug: storefront.slug }}
            className="inline-flex items-center gap-1 text-sm text-primary underline"
          >
            <ExternalLink className="h-4 w-4" /> Voir ma vitrine
          </Link>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Commandes aujourd'hui" value={stats?.ordersToday ?? 0} icon={ShoppingBag} />
        <Kpi label="CA du mois" value={`${(stats?.revenue ?? 0).toLocaleString()} DZD`} icon={DollarSign} />
        <Kpi label="Produits actifs" value={stats?.products ?? 0} icon={Package} />
        <Kpi label="Stock faible (≤5)" value={stats?.lowStock ?? 0} icon={AlertTriangle} accent />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.label} to={t.to} className="group">
            <Card className="h-full transition hover:-translate-y-0.5 hover:shadow-md">
              <CardContent className={`flex flex-col gap-3 rounded-lg bg-gradient-to-br ${t.color} p-5`}>
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-background/80 text-primary">
                  <t.icon className="h-5 w-5" />
                </div>
                <h2 className="font-semibold">{t.label}</h2>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <Card>
        <CardContent className="p-5">
          <h2 className="mb-3 font-semibold">Dernières commandes</h2>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune commande pour l'instant.</p>
          ) : (
            <ul className="divide-y">
              {recent.map((o: any) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">#{o.order_number} — {o.buyer_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(o.created_at).toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{Number(o.total).toLocaleString()} {o.currency}</span>
                    <Badge variant="secondary">{o.status}</Badge>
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

function Kpi({ label, value, icon: Icon, accent }: { label: string; value: number | string; icon: any; accent?: boolean }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div className={`rounded-lg p-2 ${accent ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-xl font-bold">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}
