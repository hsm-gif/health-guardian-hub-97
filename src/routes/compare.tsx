import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Package, X, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useCompare } from "@/hooks/use-compare";
import { compareProducts } from "@/lib/compare.functions";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
export const Route = createFileRoute("/compare")({
  component: withPublicLayout(ComparePage),
});

function ComparePage() {
  const { t } = useI18n();
  const { ids, remove, clear } = useCompare();
  const fn = useServerFn(compareProducts);

  const { data } = useQuery({
    queryKey: ["compare", ids.slice().sort().join(",")],
    queryFn: () => fn({ data: { ids } }),
    enabled: ids.length > 0,
  });

  const products = data?.products ?? [];
  const cheapest = products.length > 0 ? Math.min(...products.map((p) => Number(p.unit_price))) : 0;

  return (
    <div className="container mx-auto px-4 py-6 space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("cmp_title")}</h1>
        {ids.length > 0 && (
          <Button size="sm" variant="outline" onClick={clear}>
            {t("cmp_clear")}
          </Button>
        )}
      </div>

      {ids.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground space-y-3">
            <Package className="h-12 w-12 mx-auto opacity-30" />
            <p>{t("cmp_empty")}</p>
            <Button asChild variant="outline">
              <Link to="/social">
                <ArrowLeft className="h-4 w-4 me-1" /> {t("cmp_see_shops")}
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="text-start p-2 w-32 align-bottom">{t("cmp_feature")}</th>
                {products.map((p) => (
                  <th key={p.id} className="p-2 min-w-[180px] align-top">
                    <div className="space-y-2">
                      <div className="aspect-square bg-muted rounded flex items-center justify-center overflow-hidden">
                        {p.images?.[0] ? (
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Package className="h-10 w-10 text-muted-foreground" />
                        )}
                      </div>
                      <div className="font-semibold text-start">{p.name}</div>
                      <Button
                        aria-label={t("a11y_remove")}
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
              <Row label={t("common_price")}>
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
              <Row label={t("stock")}>
                {products.map((p) => (
                  <td key={p.id} className="p-2">
                    {p.stock > 0 ? `${p.stock} dispo` : t("sp_out_of_stock")}
                  </td>
                ))}
              </Row>
              <Row label={t("category")}>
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
              <Row label={t("supplier")}>
                {products.map((p) => (
                  <td key={p.id} className="p-2">
                    {(p.supplier as { name?: string } | null)?.name ?? "—"}
                  </td>
                ))}
              </Row>
              <Row label={t("description")}>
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
