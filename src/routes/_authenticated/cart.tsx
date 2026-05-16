import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Trash2, Plus, Minus, ShoppingBag, Package } from "lucide-react";

export const Route = createFileRoute("/_authenticated/cart")({
  component: CartPage,
});

type CartRow = {
  id: string; product_id: string; supplier_id: string; quantity: number;
  product: { name: string; unit_price: number; currency: string; stock: number; images: string[]; supplier_id: string };
};

function CartPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<CartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkout, setCheckout] = useState({
    buyer_name: "", buyer_phone: "", buyer_email: "",
    shipping_address: "", shipping_city: "", shipping_country: "Algérie", notes: "",
  });
  const [placing, setPlacing] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data, error } = await supabase.from("cart_items")
      .select("id, product_id, supplier_id, quantity, product:supplier_products(name, unit_price, currency, stock, images, supplier_id)")
      .eq("user_id", user.id);
    if (error) toast.error(error.message);
    setItems((data || []) as any);
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  const updateQty = async (id: string, qty: number) => {
    if (qty < 1) return;
    await supabase.from("cart_items").update({ quantity: qty }).eq("id", id);
    load();
  };
  const removeItem = async (id: string) => {
    await supabase.from("cart_items").delete().eq("id", id);
    load();
  };

  // Group by supplier
  const groups = useMemo(() => {
    const m = new Map<string, CartRow[]>();
    items.forEach((it) => {
      if (!it.product) return;
      const arr = m.get(it.supplier_id) || [];
      arr.push(it); m.set(it.supplier_id, arr);
    });
    return Array.from(m.entries());
  }, [items]);

  const total = items.reduce((s, it) => s + (it.product?.unit_price || 0) * it.quantity, 0);

  const placeOrder = async () => {
    if (!user) return;
    if (!checkout.buyer_name || !checkout.buyer_phone || !checkout.shipping_address) {
      toast.error("Nom, téléphone et adresse requis"); return;
    }
    setPlacing(true);
    try {
      for (const [supplierId, rows] of groups) {
        const subtotal = rows.reduce((s, r) => s + r.product.unit_price * r.quantity, 0);
        const orderNumber = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.floor(Math.random() * 999)}`;
        const { data: order, error } = await supabase.from("supplier_orders").insert({
          order_number: orderNumber, supplier_id: supplierId, buyer_id: user.id,
          buyer_name: checkout.buyer_name, buyer_phone: checkout.buyer_phone,
          buyer_email: checkout.buyer_email || null,
          shipping_address: checkout.shipping_address,
          shipping_city: checkout.shipping_city || null,
          shipping_country: checkout.shipping_country || null,
          notes: checkout.notes || null,
          subtotal, shipping_fee: 0, total: subtotal,
          currency: rows[0].product.currency, status: "pending", payment_method: "cod",
        }).select().single();
        if (error) throw error;
        const itemsPayload = rows.map((r) => ({
          order_id: order.id, product_id: r.product_id,
          product_name: r.product.name, unit_price: r.product.unit_price,
          quantity: r.quantity, line_total: r.product.unit_price * r.quantity,
        }));
        const { error: e2 } = await supabase.from("supplier_order_items").insert(itemsPayload);
        if (e2) throw e2;
      }
      await supabase.from("cart_items").delete().eq("user_id", user.id);
      toast.success("Commande passée !");
      navigate({ to: "/my-orders" });
    } catch (e: any) {
      toast.error(e.message || "Erreur");
    } finally { setPlacing(false); }
  };

  if (loading) return <div className="container mx-auto py-20 text-center"><Loader2 className="mx-auto h-8 w-8 animate-spin" /></div>;

  if (!items.length) {
    return (
      <div className="container mx-auto max-w-md py-20 text-center space-y-4">
        <ShoppingBag className="h-16 w-16 mx-auto text-muted-foreground" />
        <h2 className="text-xl font-semibold">Votre panier est vide</h2>
        <Button asChild><Link to="/social">Découvrir les boutiques</Link></Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 grid gap-6 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4">
        {groups.map(([supplierId, rows]) => (
          <Card key={supplierId}>
            <CardHeader><CardTitle className="text-base">Boutique</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {rows.map((it) => (
                <div key={it.id} className="flex gap-3 items-center border-b pb-3 last:border-0 last:pb-0">
                  <div className="h-16 w-16 bg-muted rounded flex items-center justify-center overflow-hidden">
                    {it.product.images?.[0] ? <img src={it.product.images[0]} alt="" className="h-full w-full object-cover" /> : <Package className="h-6 w-6" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{it.product.name}</div>
                    <div className="text-sm text-muted-foreground">{Number(it.product.unit_price).toLocaleString()} {it.product.currency}</div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => updateQty(it.id, it.quantity - 1)}><Minus className="h-3 w-3" /></Button>
                    <span className="w-8 text-center">{it.quantity}</span>
                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => updateQty(it.id, it.quantity + 1)}><Plus className="h-3 w-3" /></Button>
                  </div>
                  <Button size="icon" variant="ghost" onClick={() => removeItem(it.id)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <div>
        <Card>
          <CardHeader><CardTitle className="text-base">Livraison & paiement</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div><Label>Nom complet *</Label><Input value={checkout.buyer_name} onChange={(e) => setCheckout({ ...checkout, buyer_name: e.target.value })} /></div>
            <div><Label>Téléphone *</Label><Input value={checkout.buyer_phone} onChange={(e) => setCheckout({ ...checkout, buyer_phone: e.target.value })} /></div>
            <div><Label>Email</Label><Input type="email" value={checkout.buyer_email} onChange={(e) => setCheckout({ ...checkout, buyer_email: e.target.value })} /></div>
            <div><Label>Adresse *</Label><Textarea value={checkout.shipping_address} onChange={(e) => setCheckout({ ...checkout, shipping_address: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><Label>Ville</Label><Input value={checkout.shipping_city} onChange={(e) => setCheckout({ ...checkout, shipping_city: e.target.value })} /></div>
              <div><Label>Pays</Label><Input value={checkout.shipping_country} onChange={(e) => setCheckout({ ...checkout, shipping_country: e.target.value })} /></div>
            </div>
            <div><Label>Notes</Label><Textarea value={checkout.notes} onChange={(e) => setCheckout({ ...checkout, notes: e.target.value })} /></div>
            <div className="flex items-center justify-between pt-3 border-t">
              <span className="font-medium">Total</span>
              <span className="text-xl font-bold text-primary">{total.toLocaleString()} DZD</span>
            </div>
            <p className="text-xs text-muted-foreground">Paiement à la livraison</p>
            <Button className="w-full" onClick={placeOrder} disabled={placing}>
              {placing && <Loader2 className="h-4 w-4 animate-spin mr-1" />} Valider la commande
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
