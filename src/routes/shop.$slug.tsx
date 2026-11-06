import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Loader2, ShoppingCart, Store, Package, Search, Heart, GitCompare } from "lucide-react";
import { useCompare } from "@/hooks/use-compare";
import { CompareBar } from "@/components/shop/CompareBar";
import { addToWishlist } from "@/lib/wishlist.functions";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n, fmt } from "@/lib/i18n";
export const Route = createFileRoute("/shop/$slug")({
  component: withPublicLayout(ShopPage),
});

type Storefront = {
  id: string;
  supplier_id: string;
  slug: string;
  shop_name: string;
  bio: string | null;
  logo_url: string | null;
  banner_url: string | null;
  currency: string;
};
type Product = {
  id: string;
  supplier_id: string;
  name: string;
  description: string | null;
  unit_price: number;
  currency: string;
  stock: number;
  images: string[];
  shop_category: string | null;
  featured: boolean;
  sku: string | null;
};

function ShopPage() {
  const { t } = useI18n();
  const { slug } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [shop, setShop] = useState<Storefront | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("");
  const { ids: compareIds, toggle: toggleCompare, max } = useCompare();
  const addWish = useServerFn(addToWishlist);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: s } = await supabase
        .from("supplier_storefronts")
        .select("*")
        .eq("slug", slug)
        .eq("active", true)
        .maybeSingle();
      if (!s) {
        setLoading(false);
        return;
      }
      setShop(s as Storefront);
      const { data: p } = await supabase
        .from("supplier_products")
        .select("*")
        .eq("supplier_id", s.supplier_id)
        .eq("active", true)
        .order("featured", { ascending: false });
      setProducts((p || []) as Product[]);
      setLoading(false);
    })();
  }, [slug]);

  const addToCart = async (p: Product) => {
    if (!user) {
      navigate({ to: "/login" });
      return;
    }
    const { error } = await supabase.from("cart_items").upsert(
      {
        user_id: user.id,
        product_id: p.id,
        supplier_id: p.supplier_id,
        quantity: 1,
      },
      { onConflict: "user_id,product_id,variant_id" },
    );
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("wish_added_to_cart"));
  };

  const categories = Array.from(
    new Set(products.map((p) => p.shop_category).filter(Boolean) as string[]),
  );
  const filtered = products.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q.toLowerCase())) return false;
    if (cat && p.shop_category !== cat) return false;
    return true;
  });

  if (loading) {
    return (
      <div className="container mx-auto py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );
  }
  if (!shop) {
    return (
      <div className="container mx-auto py-20 text-center text-muted-foreground">
        {t("sp_not_found")}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {shop.banner_url && (
        <div
          className="h-48 w-full bg-cover bg-center md:h-64"
          style={{ backgroundImage: `url(${shop.banner_url})` }}
        />
      )}
      <div className="container mx-auto px-4 py-6">
        <div className="flex items-center gap-4">
          {shop.logo_url ? (
            <img
              src={shop.logo_url}
              alt={shop.shop_name}
              className="h-20 w-20 rounded-full border-4 border-background object-cover -mt-12 bg-background"
            />
          ) : (
            <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center -mt-12 border-4 border-background">
              <Store className="h-10 w-10" />
            </div>
          )}
          <div className="flex-1">
            <h1 className="text-2xl font-bold">{shop.shop_name}</h1>
            {shop.bio && <p className="text-sm text-muted-foreground">{shop.bio}</p>}
          </div>
          {user && (
            <Button asChild variant="outline">
              <Link to="/cart">
                <ShoppingCart className="h-4 w-4 me-1" /> {t("cart")}
              </Link>
            </Button>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("sp_search")}
              className="ps-8"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant={cat === "" ? "default" : "outline"}
              onClick={() => setCat("")}
            >
              {t("all")}
            </Button>
            {categories.map((c) => (
              <Button
                key={c}
                size="sm"
                variant={cat === c ? "default" : "outline"}
                onClick={() => setCat(c)}
              >
                {c}
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-muted-foreground">
              {t("no_products")}
            </div>
          )}
          {filtered.map((p) => (
            <Card key={p.id} className="overflow-hidden">
              <div className="aspect-square bg-muted flex items-center justify-center">
                {p.images?.[0] ? (
                  <img src={p.images[0]} alt={p.name} className="h-full w-full object-cover" />
                ) : (
                  <Package className="h-16 w-16 text-muted-foreground" />
                )}
              </div>
              <CardContent className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-medium line-clamp-2">{p.name}</h3>
                  {p.featured && <Badge variant="secondary">★</Badge>}
                </div>
                {p.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{p.description}</p>
                )}
                <div className="flex items-center justify-between">
                  <span className="font-bold text-primary">
                    {Number(p.unit_price).toLocaleString()} {p.currency}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {p.stock > 0 ? `${p.stock} dispo` : t("sp_out_of_stock")}
                  </span>
                </div>
                <Button
                  size="sm"
                  className="w-full"
                  disabled={p.stock <= 0}
                  onClick={() => addToCart(p)}
                >
                  <ShoppingCart className="h-4 w-4 me-1" /> {t("common_add")}
                </Button>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={async () => {
                      if (!user) {
                        navigate({ to: "/login" });
                        return;
                      }
                      try {
                        await addWish({ data: { item_type: "product", product_id: p.id } });
                        toast.success(t("sp_added_wishlist"));
                      } catch (e) {
                        toast.error((e as Error).message);
                      }
                    }}
                  >
                    <Heart className="h-3 w-3 me-1" /> {t("sp_wishlist")}
                  </Button>
                  <Button
                    size="sm"
                    variant={compareIds.includes(p.id) ? "default" : "outline"}
                    className="flex-1"
                    onClick={() => {
                      const r = toggleCompare(p.id);
                      if (r.full) toast.error(fmt(t("sp_max_compare"), { max }));
                    }}
                  >
                    <GitCompare className="h-3 w-3 me-1" />
                    {compareIds.includes(p.id) ? t("sp_compare_on") : t("nav_compare")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
      <CompareBar />
    </div>
  );
}
