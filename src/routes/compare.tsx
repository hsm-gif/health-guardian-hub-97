import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Package, X, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCompare } from "@/hooks/use-compare";
import { compareProducts } from "@/lib/compare.functions";

import { withPublicLayout } from "@/components/layout/PublicLayout";
export const Route = createFileRoute("/compare")({
  component: withPublicLayout(ComparePage),
});

function ComparePage() {
  const { ids, remove, clear } = useCompare();
  const fn = useServerFn(compareProducts);

  const { data } = useQuery({
    queryKey: ["compare", ids.slice().sort().join(",")],
    queryFn: () => fn({ data: { ids } }),
    enabled: ids.length > 0,
  });

  const products = data?.products ?? [];
  const cheapest =
    products.length > 0
      ? Math.min(...products.map((p) => Number(p.unit_price)))
      : 0;

  return (
    <div className="container mx-auto px-4 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Comparateur de produits</h1>
        {ids.length > 0 && (
          <Button size="sm" variant="outline" onClick={clear}>
            Tout vider
          </Button>
        )}
      </div>

      {ids.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground space-y-3">
            <Package className="h-12 w-12 mx-auto opacity-30" />
            <p>Aucun produit sélectionné. Ajoutez 2 à 4 produits depuis une boutique.</p>
            <Button asChild variant="outline">
              <Link to="/social">
                <ArrowLeft className="h-4 w-4 mr-1" /> Voir les boutiques
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="text-left p-2 w-32 align-bottom">Caractéristique</th>
                {products.map((p) => (
                  <th key={p.id} className="p-2 min-w-[180px] align-top">
                    <div className="space-y-2">
                      <div className="aspect-square bg-muted rounded flex items-center justify-center overflow-hidden">
                        {p.images?.[0] ? (
                          <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                        ) : (
                          <Package className="h-10 w-10 text-muted-foreground" />
                        )}
                      </div>
                      <div className="font-semibold text-left">{p.name}</div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() => remove(p.id)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              <Row label="Prix">
                {products.map((p) => (
                  <td key={p.id} className="p-2">
                    <span
                      className={
                        Number(p.unit_price) === cheapest
                          ? "font-bold text-success"
                          : "font-bold text-primary"
                      }
                    >
                      {Number(p.unit_price).toLocaleString()} {p.currency}
                    </span>
                  </td>
                ))}
              </Row>
              <Row label="Stock">
                {products.map((p) => (
                  <td key={p.id} className="p-2">
                    {p.stock > 0 ? `${p.stock} dispo` : "Rupture"}
                  </td>
                ))}
              </Row>
              <Row label="Catégorie">
                {products.map((p) => (
                  <td key={p.id} className="p-2">
                    {p.shop_category ?? p.category ?? "—"}
                  </td>
                ))}
              </Row>
              <Row label="SKU">
                {products.map((p) => (
                  <td key={p.id} className="p-2 text-xs text-muted-foreground">
                    {p.sku ?? "—"}
                  </td>
                ))}
              </Row>
              <Row label="Fournisseur">
                {products.map((p) => (
                  <td key={p.id} className="p-2">
                    {(p.supplier as { name?: string } | null)?.name ?? "—"}
                  </td>
                ))}
              </Row>
              <Row label="Description">
                {products.map((p) => (
                  <td key={p.id} className="p-2 text-xs">
                    {p.description ?? "—"}
                  </td>
                ))}
              </Row>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr>
      <td className="p-2 font-medium text-muted-foreground">{label}</td>
      {children}
    </tr>
  );
}
