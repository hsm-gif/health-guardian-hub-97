import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Plus, Trash2, Upload, ExternalLink, Store, Package } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { useDistinctValues, CURRENCY_OPTIONS } from "@/hooks/use-distinct-values";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/shop/manage")({
  component: ShopManagePage,
});

type Supplier = { id: string; name: string };
type Storefront = {
  id: string;
  supplier_id: string;
  slug: string;
  shop_name: string;
  bio: string | null;
  logo_url: string | null;
  banner_url: string | null;
  currency: string;
  active: boolean;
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
  active: boolean;
  sku: string | null;
};
type Order = {
  id: string;
  order_number: string;
  buyer_name: string;
  buyer_phone: string;
  shipping_address: string;
  total: number;
  currency: string;
  status: string;
  created_at: string;
};

const emptyProduct = (): Partial<Product> => ({
  name: "",
  description: "",
  unit_price: 0,
  currency: "DZD",
  stock: 0,
  images: [],
  shop_category: "",
  featured: false,
  active: true,
});

function ShopManagePage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [shop, setShop] = useState<Storefront | null>(null);
  const [creating, setCreating] = useState(false);
  const [newShop, setNewShop] = useState({ supplier_id: "", slug: "", shop_name: "", bio: "" });
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [pDialog, setPDialog] = useState(false);
  const [pForm, setPForm] = useState<Partial<Product>>(emptyProduct());
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: shopCategories = [] } = useDistinctValues("supplier_products", "shop_category", {
    column: "supplier_id",
    value: shop?.supplier_id,
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const { data: s } = await supabase
        .from("supplier_storefronts")
        .select("*")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (s) {
        setShop(s as Storefront);
        const [pRes, oRes] = await Promise.all([
          supabase
            .from("supplier_products")
            .select("*")
            .eq("supplier_id", s.supplier_id)
            .order("created_at", { ascending: false }),
          supabase
            .from("supplier_orders")
            .select("*")
            .eq("supplier_id", s.supplier_id)
            .order("created_at", { ascending: false })
            .limit(50),
        ]);
        setProducts((pRes.data || []) as Product[]);
        setOrders((oRes.data || []) as Order[]);
      } else {
        const { data: sup } = await supabase
          .from("suppliers")
          .select("id, name")
          .eq("active", true);
        setSuppliers((sup || []) as Supplier[]);
      }
      setLoading(false);
    })();
  }, [user]);

  const createShop = async () => {
    if (!user || !newShop.supplier_id || !newShop.slug || !newShop.shop_name) {
      toast.error(t("sm_all_required"));
      return;
    }
    setCreating(true);
    const { data, error } = await supabase
      .from("supplier_storefronts")
      .insert({
        supplier_id: newShop.supplier_id,
        owner_id: user.id,
        slug: newShop.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
        shop_name: newShop.shop_name,
        bio: newShop.bio || null,
      })
      .select()
      .single();
    setCreating(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setShop(data as Storefront);
    toast.success(t("sm_shop_created"));
  };

  const saveShop = async () => {
    if (!shop) return;
    const { error } = await supabase
      .from("supplier_storefronts")
      .update({
        shop_name: shop.shop_name,
        bio: shop.bio,
        logo_url: shop.logo_url,
        banner_url: shop.banner_url,
        currency: shop.currency,
        active: shop.active,
      })
      .eq("id", shop.id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("saved"));
  };

  const uploadImg = async (file: File, prefix: string) => {
    if (!user) return null;
    const path = `${user.id}/${prefix}-${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("social-media").upload(path, file);
    if (error) {
      toast.error(error.message);
      return null;
    }
    return supabase.storage.from("social-media").getPublicUrl(path).data.publicUrl;
  };

  const onLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !shop) return;
    const url = await uploadImg(f, "logo");
    if (!url) return;
    setShop({ ...shop, logo_url: url });
  };
  const onBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !shop) return;
    const url = await uploadImg(f, "banner");
    if (!url) return;
    setShop({ ...shop, banner_url: url });
  };
  const onProdImg = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = await uploadImg(f, "prod");
    if (!url) return;
    setPForm({ ...pForm, images: [...(pForm.images || []), url] });
  };

  const saveProduct = async () => {
    if (!shop || !pForm.name) {
      toast.error(t("sm_name_required"));
      return;
    }
    const payload = {
      supplier_id: shop.supplier_id,
      name: pForm.name!,
      description: pForm.description || null,
      unit_price: Number(pForm.unit_price || 0),
      currency: pForm.currency || "DZD",
      stock: Number(pForm.stock || 0),
      images: pForm.images || [],
      shop_category: pForm.shop_category || null,
      featured: !!pForm.featured,
      active: pForm.active !== false,
      sku: pForm.sku || null,
      unit: "unit",
    };
    const { error } = editingId
      ? await supabase.from("supplier_products").update(payload).eq("id", editingId)
      : await supabase.from("supplier_products").insert(payload);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("saved"));
    setPDialog(false);
    setEditingId(null);
    setPForm(emptyProduct());
    const { data } = await supabase
      .from("supplier_products")
      .select("*")
      .eq("supplier_id", shop.supplier_id)
      .order("created_at", { ascending: false });
    setProducts((data || []) as Product[]);
  };

  const deleteProduct = async (id: string) => {
    if (!confirm(t("sm_confirm_delete"))) return;
    const { error } = await supabase.from("supplier_products").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setProducts(products.filter((p) => p.id !== id));
  };

  const updateOrderStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("supplier_orders").update({ status }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    setOrders(orders.map((o) => (o.id === id ? { ...o, status } : o)));
    toast.success(t("sm_status_updated"));
  };

  if (loading)
    return (
      <div className="container mx-auto py-20 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );

  if (!shop) {
    return (
      <div className="container mx-auto max-w-xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle>{t("sm_create_title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>{t("sm_supplier_profile")}</Label>
              <Select
                value={newShop.supplier_id}
                onValueChange={(v) => setNewShop({ ...newShop, supplier_id: v })}
              >
                <SelectTrigger aria-label={t("sm_supplier_profile")}>
                  <SelectValue placeholder={t("common_choose")} />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!suppliers.length && (
                <p className="text-xs text-muted-foreground mt-1">{t("sm_ask_admin")}</p>
              )}
            </div>
            <div>
              <Label>{t("sm_shop_name")}</Label>
              <Input
                aria-label={t("sm_shop_name")}
                value={newShop.shop_name}
                onChange={(e) => setNewShop({ ...newShop, shop_name: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("sm_slug")}</Label>
              <Input
                aria-label={t("sm_slug")}
                value={newShop.slug}
                onChange={(e) => setNewShop({ ...newShop, slug: e.target.value })}
                placeholder="ma-boutique"
              />
            </div>
            <div>
              <Label>{t("sm_bio")}</Label>
              <Textarea
                aria-label={t("sm_bio")}
                value={newShop.bio}
                onChange={(e) => setNewShop({ ...newShop, bio: e.target.value })}
              />
            </div>
            <Button onClick={createShop} disabled={creating} className="w-full">
              {creating && <Loader2 className="h-4 w-4 animate-spin me-1" />} {t("common_create")}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Store className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">{shop.shop_name}</h1>
        </div>
        <Button asChild variant="outline">
          <Link to="/shop/$slug" params={{ slug: shop.slug }} target="_blank">
            <ExternalLink className="h-4 w-4 me-1" /> {t("sm_view_shop")}
          </Link>
        </Button>
      </div>

      <Tabs defaultValue="products">
        <TabsList>
          <TabsTrigger value="products">
            {t("sm_products_n")} ({products.length})
          </TabsTrigger>
          <TabsTrigger value="orders">
            {t("sm_orders_n")} ({orders.length})
          </TabsTrigger>
          <TabsTrigger value="settings">{t("settings")}</TabsTrigger>
        </TabsList>

        <TabsContent value="products">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">{t("rs_catalogue")}</CardTitle>
              <Dialog
                open={pDialog}
                onOpenChange={(o) => {
                  setPDialog(o);
                  if (!o) {
                    setEditingId(null);
                    setPForm(emptyProduct());
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4 me-1" /> {t("product")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>{editingId ? t("edit") : t("st_new")} produit</DialogTitle>
                  </DialogHeader>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <Label>{t("common_name_required")}</Label>
                      <Input
                        aria-label={t("common_name_required")}
                        value={pForm.name || ""}
                        onChange={(e) => setPForm({ ...pForm, name: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("description")}</Label>
                      <Textarea
                        aria-label={t("description")}
                        value={pForm.description || ""}
                        onChange={(e) => setPForm({ ...pForm, description: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>{t("common_price")}</Label>
                      <Input
                        aria-label={t("common_price")}
                        type="number"
                        value={pForm.unit_price || 0}
                        onChange={(e) => setPForm({ ...pForm, unit_price: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label>{t("stock")}</Label>
                      <Input
                        aria-label={t("stock")}
                        type="number"
                        value={pForm.stock || 0}
                        onChange={(e) => setPForm({ ...pForm, stock: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <Label>SKU</Label>
                      <Input
                        aria-label="SKU"
                        value={pForm.sku || ""}
                        onChange={(e) => setPForm({ ...pForm, sku: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>{t("category")}</Label>
                      <SmartCombobox
                        value={pForm.shop_category || ""}
                        onChange={(v) => setPForm({ ...pForm, shop_category: v })}
                        options={shopCategories.map((c) => ({ value: c }))}
                        placeholder={t("inv_category_placeholder")}
                        searchPlaceholder={t("inv_category_search")}
                        createLabel={t("inv_category_add")}
                      />
                    </div>
                    <div>
                      <Label>{t("currency")}</Label>
                      <SmartCombobox
                        value={pForm.currency || "DZD"}
                        onChange={(v) => setPForm({ ...pForm, currency: v })}
                        options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                        allowFreeText={false}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label>{t("sm_images")}</Label>
                      <div className="flex gap-2 flex-wrap mt-1">
                        {(pForm.images || []).map((url, i) => (
                          <div key={i} className="relative">
                            <img
                              src={url}
                              className="h-16 w-16 object-cover rounded border"
                              alt=""
                            />
                            <button
                              aria-label={t("delete")}
                              onClick={() =>
                                setPForm({
                                  ...pForm,
                                  images: pForm.images!.filter((_, x) => x !== i),
                                })
                              }
                              className="absolute -top-2 -right-2 bg-destructive text-white rounded-full p-0.5"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        <label className="h-16 w-16 flex items-center justify-center rounded border-2 border-dashed cursor-pointer hover:bg-accent">
                          <Upload className="h-5 w-5" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={onProdImg}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        aria-label={t("sm_featured")}
                        checked={!!pForm.featured}
                        onCheckedChange={(v) => setPForm({ ...pForm, featured: v })}
                      />
                      <Label>{t("sm_featured")}</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Switch
                        aria-label={t("active")}
                        checked={pForm.active !== false}
                        onCheckedChange={(v) => setPForm({ ...pForm, active: v })}
                      />
                      <Label>{t("active")}</Label>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setPDialog(false)}>
                      {t("cancel")}
                    </Button>
                    <Button onClick={saveProduct}>{t("save")}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead></TableHead>
                    <TableHead>{t("common_name")}</TableHead>
                    <TableHead>{t("category")}</TableHead>
                    <TableHead>{t("common_price")}</TableHead>
                    <TableHead>{t("stock")}</TableHead>
                    <TableHead>{t("dash_status")}</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        {p.images?.[0] ? (
                          <img
                            src={p.images[0]}
                            className="h-10 w-10 object-cover rounded"
                            alt=""
                          />
                        ) : (
                          <Package className="h-6 w-6 text-muted-foreground" />
                        )}
                      </TableCell>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell>{p.shop_category || "—"}</TableCell>
                      <TableCell>
                        {Number(p.unit_price).toLocaleString()} {p.currency}
                      </TableCell>
                      <TableCell>{p.stock}</TableCell>
                      <TableCell>
                        {p.active ? (
                          <Badge>{t("active")}</Badge>
                        ) : (
                          <Badge variant="outline">{t("inactive")}</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setEditingId(p.id);
                            setPForm(p);
                            setPDialog(true);
                          }}
                        >
                          {t("edit")}
                        </Button>
                        <Button
                          aria-label={t("delete")}
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteProduct(p.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                  {products.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground">
                        {t("no_products")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("nav_orders_received")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("ui_number_short")}</TableHead>
                    <TableHead>{t("date")}</TableHead>
                    <TableHead>{t("sm_customer")}</TableHead>
                    <TableHead>{t("address")}</TableHead>
                    <TableHead>{t("total")}</TableHead>
                    <TableHead>{t("dash_status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-mono text-xs">{o.order_number}</TableCell>
                      <TableCell>{formatDate(o.created_at, lang)}</TableCell>
                      <TableCell>
                        <div>{o.buyer_name}</div>
                        <div className="text-xs text-muted-foreground">{o.buyer_phone}</div>
                      </TableCell>
                      <TableCell className="text-xs">{o.shipping_address}</TableCell>
                      <TableCell className="font-medium">
                        {Number(o.total).toLocaleString()} {o.currency}
                      </TableCell>
                      <TableCell>
                        <Select value={o.status} onValueChange={(v) => updateOrderStatus(o.id, v)}>
                          <SelectTrigger aria-label={t("tx_status")} className="w-[140px] h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">{t("status_pending")}</SelectItem>
                            <SelectItem value="confirmed">{t("sm_order_confirmed")}</SelectItem>
                            <SelectItem value="shipped">{t("sm_order_shipped")}</SelectItem>
                            <SelectItem value="delivered">{t("sm_order_delivered")}</SelectItem>
                            <SelectItem value="cancelled">{t("cancelled")}</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  ))}
                  {orders.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        {t("no_orders")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settings">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("sm_settings_title")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>{t("common_name")}</Label>
                <Input
                  aria-label={t("common_name")}
                  value={shop.shop_name}
                  onChange={(e) => setShop({ ...shop, shop_name: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Label>{t("sm_bio")}</Label>
                <Textarea
                  aria-label={t("sm_bio")}
                  value={shop.bio || ""}
                  onChange={(e) => setShop({ ...shop, bio: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("cm_logo")}</Label>
                {shop.logo_url && (
                  <img
                    src={shop.logo_url}
                    alt=""
                    className="h-20 w-20 rounded-full object-cover my-2"
                  />
                )}
                <Input type="file" accept="image/*" onChange={onLogo} />
              </div>
              <div>
                <Label>{t("sm_banner")}</Label>
                {shop.banner_url && (
                  <img
                    src={shop.banner_url}
                    alt=""
                    className="h-20 w-full object-cover rounded my-2"
                  />
                )}
                <Input type="file" accept="image/*" onChange={onBanner} />
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  aria-label={t("sm_shop_active")}
                  checked={shop.active}
                  onCheckedChange={(v) => setShop({ ...shop, active: v })}
                />
                <Label>{t("sm_shop_active")}</Label>
              </div>
              <div className="sm:col-span-2">
                <Button onClick={saveShop}>{t("save")}</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
