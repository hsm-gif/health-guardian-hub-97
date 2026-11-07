import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Trash2, Plus, Minus, ShoppingBag, Package, Tag, Check, X } from "lucide-react";
import { validatePromo } from "@/lib/promo.functions";
import { checkoutCart } from "@/lib/checkout.functions";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/cart")({
  component: CartPage,
});

type CartRow = {
  id: string;
  product_id: string;
  supplier_id: string;
  quantity: number;
  product: {
    name: string;
    unit_price: number;
    currency: string;
    stock: number;
    images: string[];
    supplier_id: string;
  };
};

function CartPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const validateFn = useServerFn(validatePromo);
  const checkoutFn = useServerFn(checkoutCart);
  const [items, setItems] = useState<CartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkout, setCheckout] = useState({
    buyer_name: "",
    buyer_phone: "",
    buyer_email: "",
    shipping_address: "",
    shipping_city: "",
    shipping_country: "Algérie",
    notes: "",
  });
  const [placing, setPlacing] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState<{ code: string; discount_cents: number } | null>(null);
  const [validating, setValidating] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase
      .from("cart_items")
      .select(
        "id, product_id, supplier_id, quantity, product:supplier_products(name, unit_price, currency, stock, images, supplier_id)",
      )
      .eq("user_id", user.id);
    if (error) toast.error(error.message);
    setItems((data || []) as never);
    setLoading(false);
  };
  useEffect(() => {
    load(); /* eslint-disable-next-line */
  }, [user]);

  const updateQty = async (id: string, qty: number) => {
    if (qty < 1) return;
    await supabase.from("cart_items").update({ quantity: qty }).eq("id", id);
    load();
  };
  const removeItem = async (id: string) => {
    await supabase.from("cart_items").delete().eq("id", id);
    load();
  };

  const groups = useMemo(() => {
    const m = new Map<string, CartRow[]>();
    items.forEach((it) => {
      if (!it.product) return;
      const arr = m.get(it.supplier_id) || [];
      arr.push(it);
      m.set(it.supplier_id, arr);
    });
    return Array.from(m.entries());
  }, [items]);

  const subtotal = items.reduce((s, it) => s + (it.product?.unit_price || 0) * it.quantity, 0);
  const discount = (promo?.discount_cents ?? 0) / 100;
  const total = Math.max(0, subtotal - discount);
  const currency = items[0]?.product?.currency ?? "DZD";

  const applyPromo = async () => {
    if (!promoInput.trim()) return;
    setValidating(true);
    try {
      const lines = items
        .filter((it) => it.product)
        .map((it) => ({
          product_id: it.product_id,
          supplier_id: it.supplier_id,
          unit_price_cents: Math.round(Number(it.product.unit_price) * 100),
          quantity: it.quantity,
        }));
      const r = await validateFn({ data: { code: promoInput, currency, lines } });
      if (!r.ok) {
        toast.error(r.reason);
        setPromo(null);
      } else {
        setPromo({ code: r.code, discount_cents: r.discount_cents });
        toast.success(
          fmt(t("cart_promo_applied"), {
            amount: `${(r.discount_cents / 100).toLocaleString()} ${currency}`,
          }),
        );
      }
    } finally {
      setValidating(false);
    }
  };

  const placeOrder = async () => {
    if (!user) return;
    if (!checkout.buyer_name || !checkout.buyer_phone || !checkout.shipping_address) {
      toast.error(t("cart_required_fields"));
      return;
    }
    setPlacing(true);
    try {
      await checkoutFn({
        data: {
          buyer_name: checkout.buyer_name,
          buyer_phone: checkout.buyer_phone,
          buyer_email: checkout.buyer_email || null,
          shipping_address: checkout.shipping_address,
          shipping_city: checkout.shipping_city || null,
          shipping_country: checkout.shipping_country || null,
          notes: checkout.notes || null,
          promo_code: promo?.code ?? null,
        },
      });
      toast.success(t("cart_order_placed"));
      navigate({ to: "/my-orders" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("error"));
    } finally {
      setPlacing(false);
    }
  };

  if (loading)
    return (
      <div className="container mx-auto py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );

  if (!items.length) {
    return (
      <div className="container mx-auto max-w-md py-20 text-center space-y-4">
        <ShoppingBag className="h-16 w-16 mx-auto text-muted-foreground" />
        <h2 className="text-xl font-semibold">{t("cart_empty")}</h2>
        <Button asChild>
          <Link to="/social">{t("common_discover_shops")}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4">
        {groups.map(([supplierId, rows]) => (
          <Card key={supplierId}>
            <CardHeader>
              <CardTitle className="text-base">{t("common_shop")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {rows.map((it) => (
                <div
                  key={it.id}
                  className="flex gap-3 items-center border-b pb-3 last:border-0 last:pb-0"
                >
                  <div className="h-16 w-16 bg-muted rounded flex items-center justify-center overflow-hidden">
                    {it.product.images?.[0] ? (
                      <img
                        src={it.product.images[0]}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-6 w-6" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{it.product.name}</div>
                    <div className="text-sm text-muted-foreground">
                      {Number(it.product.unit_price).toLocaleString()} {it.product.currency}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      aria-label={t("a11y_decrease")}
                      size="icon"
                      variant="outline"
                      className="h-8 w-8"
                      onClick={() => updateQty(it.id, it.quantity - 1)}
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className="w-8 text-center">{it.quantity}</span>
                    <Button
                      aria-label={t("a11y_increase")}
                      size="icon"
                      variant="outline"
                      className="h-8 w-8"
                      onClick={() => updateQty(it.id, it.quantity + 1)}
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                  <Button
                    aria-label={t("delete")}
                    size="icon"
                    variant="ghost"
                    onClick={() => removeItem(it.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("cart_delivery_payment")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>{t("cart_full_name")}</Label>
              <Input
                aria-label={t("cart_full_name")}
                value={checkout.buyer_name}
                onChange={(e) => setCheckout({ ...checkout, buyer_name: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("cart_phone")}</Label>
              <Input
                aria-label={t("cart_phone")}
                value={checkout.buyer_phone}
                onChange={(e) => setCheckout({ ...checkout, buyer_phone: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("common_email")}</Label>
              <Input
                aria-label={t("common_email")}
                type="email"
                value={checkout.buyer_email}
                onChange={(e) => setCheckout({ ...checkout, buyer_email: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("cart_address")}</Label>
              <Textarea
                aria-label={t("cart_address")}
                value={checkout.shipping_address}
                onChange={(e) => setCheckout({ ...checkout, shipping_address: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>{t("cart_city")}</Label>
                <Input
                  aria-label={t("cart_city")}
                  value={checkout.shipping_city}
                  onChange={(e) => setCheckout({ ...checkout, shipping_city: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("cart_country")}</Label>
                <Input
                  aria-label={t("cart_country")}
                  value={checkout.shipping_country}
                  onChange={(e) => setCheckout({ ...checkout, shipping_country: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>{t("notes")}</Label>
              <Textarea
                aria-label={t("notes")}
                value={checkout.notes}
                onChange={(e) => setCheckout({ ...checkout, notes: e.target.value })}
              />
            </div>

            <div className="space-y-1 pt-2 border-t">
              <Label className="flex items-center gap-1">
                <Tag className="h-3 w-3" /> {t("cart_promo_code")}
              </Label>
              {promo ? (
                <div className="flex items-center justify-between rounded-md bg-success/10 px-3 py-2 text-sm">
                  <span className="flex items-center gap-1 font-mono">
                    <Check className="h-3 w-3 text-success" /> {promo.code}
                  </span>
                  <button
                    aria-label={t("a11y_remove")}
                    onClick={() => {
                      setPromo(null);
                      setPromoInput("");
                    }}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    placeholder="WELCOME10"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  />
                  <Button
                    variant="outline"
                    onClick={applyPromo}
                    disabled={validating || !promoInput.trim()}
                  >
                    {validating ? <Loader2 className="h-4 w-4 animate-spin" /> : t("apply")}
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-1 pt-3 border-t text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>{t("subtotal")}</span>
                <span>
                  {subtotal.toLocaleString()} {currency}
                </span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-success">
                  <span>{t("cart_discount")}</span>
                  <span>
                    -{discount.toLocaleString()} {currency}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="font-medium">{t("total")}</span>
                <span className="text-xl font-bold text-primary">
                  {total.toLocaleString()} {currency}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t("cart_cod")}</p>
            <Button className="w-full" onClick={placeOrder} disabled={placing}>
              {placing && <Loader2 className="h-4 w-4 animate-spin me-1" />} {t("cart_place_order")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
