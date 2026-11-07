import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Truck, Plus, Loader2, Trash2, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/suppliers")({
  component: AdminSuppliers,
});

type Supplier = {
  id: string;
  name: string;
  category: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
  active: boolean;
};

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
  active: boolean;
};

function AdminSuppliers() {
  const { t } = useI18n();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [supOpen, setSupOpen] = useState(false);
  const [prodOpen, setProdOpen] = useState(false);
  const [supForm, setSupForm] = useState({
    name: "",
    category: "",
    contact_name: "",
    email: "",
    phone: "",
    city: "",
  });
  const [prodForm, setProdForm] = useState({
    name: "",
    sku: "",
    category: "",
    unit: "unit",
    unit_price: "0",
    stock: "0",
  });

  const load = async () => {
    setLoading(true);
    // Products of the selected supplier only (P5 / A3): the whole catalogue
    // of every supplier was read at once and stopped at 1,000 rows.
    const [{ data: s }, { data: p }] = await Promise.all([
      supabase.from("suppliers").select("*").order("name").limit(1000),
      selected
        ? supabase
            .from("supplier_products")
            .select("*")
            .eq("supplier_id", selected)
            .order("name")
            .limit(1000)
        : Promise.resolve({ data: [] }),
    ]);
    setSuppliers((s ?? []) as Supplier[]);
    setProducts((p ?? []) as Product[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, [selected]);

  const createSupplier = async () => {
    if (!supForm.name.trim()) {
      toast.error(t("name") + " ?");
      return;
    }
    const { error } = await supabase.from("suppliers").insert({
      name: supForm.name.trim(),
      category: supForm.category || null,
      contact_name: supForm.contact_name || null,
      email: supForm.email || null,
      phone: supForm.phone || null,
      city: supForm.city || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("sup_saved"));
    setSupOpen(false);
    setSupForm({
      name: "",
      category: "",
      contact_name: "",
      email: "",
      phone: "",
      city: "",
    });
    load();
  };

  const createProduct = async () => {
    if (!selected || !prodForm.name.trim()) {
      toast.error(t("product") + " ?");
      return;
    }
    const { error } = await supabase.from("supplier_products").insert({
      supplier_id: selected,
      name: prodForm.name.trim(),
      sku: prodForm.sku || null,
      category: prodForm.category || null,
      unit: prodForm.unit || "unit",
      unit_price: Number(prodForm.unit_price) || 0,
      stock: Number(prodForm.stock) || 0,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("sup_saved"));
    setProdOpen(false);
    setProdForm({
      name: "",
      sku: "",
      category: "",
      unit: "unit",
      unit_price: "0",
      stock: "0",
    });
    load();
  };

  const toggleSup = async (id: string, active: boolean) => {
    await supabase.from("suppliers").update({ active }).eq("id", id);
    load();
  };
  const toggleProd = async (id: string, active: boolean) => {
    await supabase.from("supplier_products").update({ active }).eq("id", id);
    load();
  };
  const removeSup = async (id: string) => {
    if (!confirm(t("sup_confirm_delete_supplier"))) return;
    await supabase.from("suppliers").delete().eq("id", id);
    if (selected === id) setSelected(null);
    load();
  };
  const removeProd = async (id: string) => {
    if (!confirm(t("sup_confirm_delete_product"))) return;
    await supabase.from("supplier_products").delete().eq("id", id);
    load();
  };

  const supProducts = selected ? products.filter((p) => p.supplier_id === selected) : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Truck className="h-6 w-6 text-primary" /> {t("manage_suppliers")}
        </h1>
        <Button onClick={() => setSupOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_supplier")}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("suppliers")} ({suppliers.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Loader2 className="mx-auto h-6 w-6 animate-spin" />
            ) : suppliers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("no_suppliers")}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("name")}</TableHead>
                    <TableHead>{t("category")}</TableHead>
                    <TableHead>{t("contact")}</TableHead>
                    <TableHead></TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((s) => (
                    <TableRow
                      key={s.id}
                      className={selected === s.id ? "cursor-pointer bg-accent" : "cursor-pointer"}
                      onClick={() => setSelected(s.id)}
                    >
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="text-xs">{s.category}</TableCell>
                      <TableCell className="text-xs">
                        {s.phone || s.email || s.contact_name}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Switch
                          aria-label={t("active")}
                          checked={s.active}
                          onCheckedChange={(v) => toggleSup(s.id, v)}
                        />
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Button
                          aria-label={t("delete")}
                          size="sm"
                          variant="ghost"
                          onClick={() => removeSup(s.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="h-4 w-4" /> {t("products")} ({supProducts.length})
            </CardTitle>
            <Button size="sm" disabled={!selected} onClick={() => setProdOpen(true)}>
              <Plus className="h-4 w-4" /> {t("add_product")}
            </Button>
          </CardHeader>
          <CardContent>
            {!selected ? (
              <p className="py-8 text-center text-sm text-muted-foreground">← {t("supplier")}</p>
            ) : supProducts.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("no_products")}</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("product")}</TableHead>
                    <TableHead>{t("unit_price")}</TableHead>
                    <TableHead>{t("stock")}</TableHead>
                    <TableHead></TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {supProducts.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.sku} · {p.unit}
                        </div>
                      </TableCell>
                      <TableCell>
                        {Number(p.unit_price).toFixed(2)} {p.currency}
                      </TableCell>
                      <TableCell>{p.stock}</TableCell>
                      <TableCell>
                        <Switch
                          aria-label={t("active")}
                          checked={p.active}
                          onCheckedChange={(v) => toggleProd(p.id, v)}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          aria-label={t("delete")}
                          size="sm"
                          variant="ghost"
                          onClick={() => removeProd(p.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={supOpen} onOpenChange={setSupOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("add_supplier")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("name")}</Label>
              <Input
                aria-label={t("name")}
                value={supForm.name}
                onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("category")}</Label>
                <Input
                  aria-label={t("category")}
                  value={supForm.category}
                  onChange={(e) => setSupForm({ ...supForm, category: e.target.value })}
                  placeholder={t("sup_category_ph")}
                />
              </div>
              <div>
                <Label>{t("contact")}</Label>
                <Input
                  aria-label={t("contact")}
                  value={supForm.contact_name}
                  onChange={(e) => setSupForm({ ...supForm, contact_name: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("common_email")}</Label>
                <Input
                  aria-label={t("common_email")}
                  type="email"
                  value={supForm.email}
                  onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("phone")}</Label>
                <Input
                  aria-label={t("phone")}
                  value={supForm.phone}
                  onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <Label>{t("city")}</Label>
                <Input
                  aria-label={t("city")}
                  value={supForm.city}
                  onChange={(e) => setSupForm({ ...supForm, city: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setSupOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={createSupplier}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={prodOpen} onOpenChange={setProdOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("add_product")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("product")}</Label>
              <Input
                aria-label={t("product")}
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>SKU</Label>
                <Input
                  aria-label="SKU"
                  value={prodForm.sku}
                  onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("category")}</Label>
                <Input
                  aria-label={t("category")}
                  value={prodForm.category}
                  onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("sup_unit")}</Label>
                <Select
                  value={prodForm.unit}
                  onValueChange={(v) => setProdForm({ ...prodForm, unit: v })}
                >
                  <SelectTrigger aria-label={t("sup_unit")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unit">{t("sup_unit_unit")}</SelectItem>
                    <SelectItem value="box">{t("sup_unit_box")}</SelectItem>
                    <SelectItem value="pack">{t("sup_unit_pack")}</SelectItem>
                    <SelectItem value="kg">kg</SelectItem>
                    <SelectItem value="L">L</SelectItem>
                    <SelectItem value="ml">ml</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("unit_price")} (DZD)</Label>
                <Input
                  aria-label={t("unit_price")}
                  type="number"
                  value={prodForm.unit_price}
                  onChange={(e) => setProdForm({ ...prodForm, unit_price: e.target.value })}
                />
              </div>
              <div className="col-span-2">
                <Label>{t("stock")}</Label>
                <Input
                  aria-label={t("stock")}
                  type="number"
                  value={prodForm.stock}
                  onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setProdOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={createProduct}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
