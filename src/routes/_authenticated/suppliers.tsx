import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Truck, ShoppingCart, Loader2, Plus, Minus, Trash2, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/suppliers")({
  component: SuppliersCatalog,
});

type Supplier = { id: string; name: string; category: string | null; city: string | null };
type Product = {
  id: string;
  supplier_id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  unit_price: number;
  currency: string;
  stock: number;
};
type CartItem = { product: Product; qty: number };

function SuppliersCatalog() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [supId, setSupId] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [notes, setNotes] = useState("");
  const [expectedAt, setExpectedAt] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: s }, { data: p }] = await Promise.all([
      supabase.from("suppliers").select("id,name,category,city").eq("active", true).order("name"),
      supabase.from("supplier_products").select("*").eq("active", true).order("name"),
    ]);
    setSuppliers((s ?? []) as Supplier[]);
    setProducts((p ?? []) as Product[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return products.filter(
      (p) =>
        (supId === "all" || p.supplier_id === supId) &&
        (!search ||
          p.name.toLowerCase().includes(search.toLowerCase()) ||
          (p.sku ?? "").toLowerCase().includes(search.toLowerCase())),
    );
  }, [products, supId, search]);

  const cartBySupplier = useMemo(() => {
    const m = new Map<string, CartItem[]>();
    for (const item of cart) {
      const arr = m.get(item.product.supplier_id) ?? [];
      arr.push(item);
      m.set(item.product.supplier_id, arr);
    }
    return m;
  }, [cart]);

  const addToCart = (p: Product) => {
    setCart((c) => {
      const idx = c.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        const next = [...c];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...c, { product: p, qty: 1 }];
    });
  };
  const setQty = (id: string, qty: number) => {
    setCart((c) =>
      qty <= 0
        ? c.filter((i) => i.product.id !== id)
        : c.map((i) => (i.product.id === id ? { ...i, qty } : i)),
    );
  };

  const submitOrders = async () => {
    if (!user || cart.length === 0) return;
    setSubmitting(true);
    try {
      for (const [supplierId, items] of cartBySupplier) {
        const subtotal = items.reduce((sum, i) => sum + Number(i.product.unit_price) * i.qty, 0);
        const orderNumber = `PO-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const { data: order, error } = await supabase
          .from("purchase_orders")
          .insert({
            order_number: orderNumber,
            supplier_id: supplierId,
            requested_by: user.id,
            subtotal,
            total: subtotal,
            notes: notes || null,
            expected_at: expectedAt || null,
          })
          .select()
          .single();
        if (error) throw error;
        const itemsPayload = items.map((i) => ({
          order_id: order.id,
          product_id: i.product.id,
          product_name: i.product.name,
          quantity: i.qty,
          unit_price: i.product.unit_price,
          line_total: Number(i.product.unit_price) * i.qty,
        }));
        const { error: itemsErr } = await supabase
          .from("purchase_order_items")
          .insert(itemsPayload);
        if (itemsErr) throw itemsErr;
      }
      toast.success("OK");
      setCart([]);
      setNotes("");
      setExpectedAt("");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const supplierName = (id: string) => suppliers.find((s) => s.id === id)?.name ?? "";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Truck className="h-6 w-6 text-primary" /> {t("supplier_catalog")}
        </h1>
        <Button asChild variant="outline" size="sm">
          <Link to="/suppliers/orders">
            <FileText className="h-4 w-4" /> {t("purchase_orders")}
          </Link>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardContent className="flex flex-wrap gap-3 pt-6">
              <Select value={supId} onValueChange={setSupId}>
                <SelectTrigger aria-label={t("supplier")} className="w-[220px]">
                  <SelectValue placeholder={t("supplier")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">— {t("suppliers")} —</SelectItem>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                className="max-w-xs flex-1"
                placeholder={t("product")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </CardContent>
          </Card>

          {loading ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin" />
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("no_products")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {filtered.map((p) => (
                <Card key={p.id}>
                  <CardContent className="space-y-2 pt-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {supplierName(p.supplier_id)}
                          {p.sku ? ` · ${p.sku}` : ""}
                        </div>
                      </div>
                      {p.category && (
                        <Badge variant="secondary" className="text-xs">
                          {p.category}
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-base font-bold text-primary">
                          {Number(p.unit_price).toFixed(2)} {p.currency}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          / {p.unit} · {t("stock")}: {p.stock}
                        </div>
                      </div>
                      <Button size="sm" onClick={() => addToCart(p)}>
                        <Plus className="h-4 w-4" /> {t("add_to_order")}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingCart className="h-4 w-4" /> {t("cart")} ({cart.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {cart.length === 0 ? (
              <p className="text-sm text-muted-foreground">—</p>
            ) : (
              <>
                {[...cartBySupplier.entries()].map(([sid, items]) => (
                  <div key={sid} className="space-y-2 rounded-md border p-2">
                    <div className="text-xs font-semibold text-muted-foreground">
                      {supplierName(sid)}
                    </div>
                    {items.map((i) => (
                      <div key={i.product.id} className="flex items-center gap-2 text-sm">
                        <span className="flex-1 truncate">{i.product.name}</span>
                        <Button
                          aria-label={t("a11y_decrease")}
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => setQty(i.product.id, i.qty - 1)}
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-6 text-center">{i.qty}</span>
                        <Button
                          aria-label={t("a11y_increase")}
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => setQty(i.product.id, i.qty + 1)}
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Button
                          aria-label={t("delete")}
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          onClick={() => setQty(i.product.id, 0)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                    <div className="text-right text-xs font-medium">
                      {items
                        .reduce((s, i) => s + Number(i.product.unit_price) * i.qty, 0)
                        .toFixed(2)}{" "}
                      DZD
                    </div>
                  </div>
                ))}
                <div>
                  <Label className="text-xs">{t("expected_at")}</Label>
                  <Input
                    aria-label={t("expected_at")}
                    type="date"
                    value={expectedAt}
                    onChange={(e) => setExpectedAt(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("notes")}</Label>
                  <Input
                    aria-label={t("notes")}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
                <Button className="w-full" onClick={submitOrders} disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("submit_order")}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
