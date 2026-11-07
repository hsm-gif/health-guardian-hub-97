import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Heart, Trash2, ShoppingCart, Package, Store } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { listWishlist, removeFromWishlist, moveWishlistToCart } from "@/lib/wishlist.functions";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/wishlist")({
  component: WishlistPage,
});

function WishlistPage() {
  const { t } = useI18n();
  const list = useServerFn(listWishlist);
  const remove = useServerFn(removeFromWishlist);
  const move = useServerFn(moveWishlistToCart);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["wishlist"],
    queryFn: () => list(),
  });

  const removeMut = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wishlist"] }),
  });
  const moveMut = useMutation({
    mutationFn: (id: string) => move({ data: { id } }),
    onSuccess: () => {
      toast.success(t("wish_added_to_cart"));
      qc.invalidateQueries({ queryKey: ["wishlist"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const items = data?.items ?? [];

  return (
    <div className="container mx-auto px-4 py-6 space-y-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Heart className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("wish_title")}</h1>
          <p className="text-sm text-muted-foreground">
            {fmt(t(items.length > 1 ? "wish_saved_many" : "wish_saved_one"), { n: items.length })}
            {items.length > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {isLoading ? (
        <p className="text-center py-12 text-muted-foreground">{t("state_loading")}</p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground space-y-3">
            <Heart className="h-12 w-12 mx-auto opacity-30" />
            <p>{t("wish_empty")}</p>
            <Button asChild variant="outline">
              <Link to="/social">{t("common_discover_shops")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((it) => {
            const isProduct = it.item_type === "product";
            const p = it.product as {
              name: string;
              unit_price: number;
              currency: string;
              stock: number;
              images: string[];
            } | null;
            const s = it.storefront as {
              title: string;
              slug: string;
              hero_image_url: string | null;
              price_cents: number;
              currency: string;
              status: string;
            } | null;
            const img = isProduct ? p?.images?.[0] : s?.hero_image_url;
            const title = isProduct ? p?.name : s?.title;
            const price = isProduct
              ? `${Number(p?.unit_price ?? 0).toLocaleString()} ${p?.currency ?? ""}`
              : `${((s?.price_cents ?? 0) / 100).toLocaleString()} ${s?.currency ?? ""}`;
            return (
              <Card key={it.id} className="overflow-hidden">
                <div className="aspect-square bg-muted flex items-center justify-center">
                  {img ? (
                    <img src={img} alt={title ?? ""} className="h-full w-full object-cover" />
                  ) : isProduct ? (
                    <Package className="h-12 w-12 text-muted-foreground" />
                  ) : (
                    <Store className="h-12 w-12 text-muted-foreground" />
                  )}
                </div>
                <CardContent className="p-3 space-y-2">
                  <h3 className="font-medium line-clamp-2 text-sm">{title ?? "—"}</h3>
                  <p className="font-bold text-primary">{price}</p>
                  <div className="flex gap-1">
                    {isProduct ? (
                      <Button
                        size="sm"
                        className="flex-1"
                        disabled={(p?.stock ?? 0) <= 0 || moveMut.isPending}
                        onClick={() => moveMut.mutate(it.id)}
                      >
                        <ShoppingCart className="h-3 w-3 me-1" /> {t("cart")}
                      </Button>
                    ) : (
                      s?.slug && (
                        <Button asChild size="sm" className="flex-1">
                          <Link to="/p/$slug" params={{ slug: s.slug }}>
                            {t("common_view")}
                          </Link>
                        </Button>
                      )
                    )}
                    <Button
                      aria-label={t("delete")}
                      size="icon"
                      variant="ghost"
                      onClick={() => removeMut.mutate(it.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
