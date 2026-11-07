import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { Loader2, Plus, Trash2, Pencil, AlertTriangle, RefreshCcw, BellOff } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { useDistinctValues, CURRENCY_OPTIONS, UNIT_DEFAULTS } from "@/hooks/use-distinct-values";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/clinic/inventory")({
  component: ClinicInventoryPage,
});

type Clinic = { id: string; slug: string; name: string };
type Item = {
  id: string;
  clinic_id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  quantity: number;
  min_quantity: number;
  purchase_price: number;
  sale_price: number;
  currency: string;
  expiry_date: string | null;
  batch_number: string | null;
  supplier_name: string | null;
  notes: string | null;
  active: boolean;
};
type Alert = {
  id: string;
  inventory_id: string;
  alert_type: "low_stock" | "expiring_soon" | "expired";
  severity: "info" | "warning" | "critical";
  message: string;
  acknowledged: boolean;
  created_at: string;
};

const emptyItem = (): Partial<Item> => ({
  name: "",
  sku: "",
  category: "",
  unit: "unit",
  quantity: 0,
  min_quantity: 0,
  purchase_price: 0,
  sale_price: 0,
  currency: "DZD",
  expiry_date: "",
  batch_number: "",
  supplier_name: "",
  notes: "",
});

function ClinicInventoryPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicId, setClinicId] = useState<string>("");
  const [items, setItems] = useState<Item[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Item>>(emptyItem());
  const qc = useQueryClient();

  const { data: categoriesRaw = [] } = useDistinctValues("clinic_inventory", "category", {
    column: "clinic_id",
    value: clinicId,
  });
  const categories = useMemo(() => categoriesRaw, [categoriesRaw]);
  const { data: unitsRaw = [] } = useDistinctValues(
    "clinic_inventory",
    "unit",
    { column: "clinic_id", value: clinicId },
    UNIT_DEFAULTS,
  );
  const units = useMemo(() => unitsRaw, [unitsRaw]);
  const { data: suppliers = [] } = useQuery({
    queryKey: ["suppliers-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suppliers")
        .select("id, name, city")
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return (data ?? []) as { id: string; name: string; city: string | null }[];
    },
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: members } = await supabase
        .from("clinic_members")
        .select("clinic_id, clinics(id, slug, name)")
        .eq("user_id", user.id);
      const list = (members ?? []).map((m) => m.clinics).filter(Boolean) as Clinic[];
      setClinics(list);
      if (list[0]) setClinicId(list[0].id);
      setLoading(false);
    })();
  }, [user]);

  const reload = async () => {
    if (!clinicId) return;
    const [{ data: inv }, { data: al }] = await Promise.all([
      supabase
        .from("clinic_inventory")
        .select("*")
        .eq("clinic_id", clinicId)
        .order("name", { ascending: true }),
      supabase
        .from("inventory_alerts")
        .select("*")
        .eq("clinic_id", clinicId)
        .eq("acknowledged", false)
        .order("created_at", { ascending: false }),
    ]);
    setItems((inv ?? []) as Item[]);
    setAlerts((al ?? []) as Alert[]);
  };

  useEffect(() => {
    if (clinicId) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicId]);

  const todayStr = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const expired = items.filter((i) => i.expiry_date && i.expiry_date < todayStr).length;
    const expiringSoon = items.filter(
      (i) => i.expiry_date && i.expiry_date >= todayStr && i.expiry_date <= in30,
    ).length;
    const lowStock = items.filter(
      (i) => i.min_quantity > 0 && Number(i.quantity) <= Number(i.min_quantity),
    ).length;
    return { expired, expiringSoon, lowStock, total: items.length };
  }, [items, todayStr, in30]);

  const openCreate = () => {
    setEditing(emptyItem());
    setOpen(true);
  };
  const openEdit = (it: Item) => {
    setEditing({ ...it, expiry_date: it.expiry_date ?? "" });
    setOpen(true);
  };

  const save = async () => {
    if (!clinicId || !editing.name?.trim()) {
      toast.error(t("inv_name_required"));
      return;
    }
    const payload = {
      clinic_id: clinicId,
      name: editing.name!.trim(),
      sku: editing.sku || null,
      category: editing.category || null,
      unit: editing.unit || "unit",
      quantity: Number(editing.quantity || 0),
      min_quantity: Number(editing.min_quantity || 0),
      purchase_price: Number(editing.purchase_price || 0),
      sale_price: Number(editing.sale_price || 0),
      currency: editing.currency || "DZD",
      expiry_date: editing.expiry_date ? editing.expiry_date : null,
      batch_number: editing.batch_number || null,
      supplier_name: editing.supplier_name || null,
      notes: editing.notes || null,
    };
    const { error } = editing.id
      ? await supabase.from("clinic_inventory").update(payload).eq("id", editing.id)
      : await supabase.from("clinic_inventory").insert(payload);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editing.id ? t("inv_updated") : t("inv_added"));
    setOpen(false);
    reload();
  };

  const remove = async (id: string) => {
    if (!confirm(t("inv_confirm_delete"))) return;
    const { error } = await supabase.from("clinic_inventory").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("deleted"));
    reload();
  };

  const ackAlert = async (id: string) => {
    const { error } = await supabase
      .from("inventory_alerts")
      .update({
        acknowledged: true,
        acknowledged_at: new Date().toISOString(),
        acknowledged_by: user?.id,
      })
      .eq("id", id);
    if (error) return toast.error(error.message);
    reload();
  };

  const runCheck = async () => {
    const { error } = await supabase.rpc("generate_inventory_alerts");
    if (error) return toast.error(error.message);
    toast.success(t("inv_check_done"));
    reload();
  };

  const expiryBadge = (date: string | null) => {
    if (!date) return null;
    if (date < todayStr) return <Badge variant="destructive">{t("st_expired")}</Badge>;
    if (date <= in30) return <Badge className="bg-warning text-white">{t("inv_soon")}</Badge>;
    return <Badge variant="outline">OK</Badge>;
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (clinics.length === 0) {
    return (
      <div className="container mx-auto p-6">
        <Card>
          <CardContent className="p-6 text-center text-muted-foreground">
            {t("inv_not_member")}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("inv_stock_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("inv_subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {clinics.length > 1 && (
            <Select value={clinicId} onValueChange={setClinicId}>
              <SelectTrigger aria-label={t("common_clinic")} className="w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {clinics.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button variant="outline" size="sm" onClick={runCheck}>
            <RefreshCcw className="h-4 w-4" /> {t("inv_check_alerts")}
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" /> {t("common_add")}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t("products")}</div>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t("inv_low_stock")}</div>
            <div className="text-2xl font-bold text-warning-ink">{stats.lowStock}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t("inv_expiring_soon")}</div>
            <div className="text-2xl font-bold text-warning-ink">{stats.expiringSoon}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{t("st_expired")}</div>
            <div className="text-2xl font-bold text-destructive">{stats.expired}</div>
          </CardContent>
        </Card>
      </div>

      {alerts.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-warning-ink" />{" "}
              {fmt(t("inv_alerts_n"), { n: alerts.length })}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-md border p-3 text-sm"
              >
                <div className="flex items-center gap-2">
                  <Badge variant={a.severity === "critical" ? "destructive" : "secondary"}>
                    {a.alert_type === "expired"
                      ? t("st_expired")
                      : a.alert_type === "expiring_soon"
                        ? t("inv_soon")
                        : t("inv_stock_low_badge")}
                  </Badge>
                  <span>{a.message}</span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => ackAlert(a.id)}>
                  <BellOff className="h-4 w-4" /> {t("inv_mark_read")}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("product")}</TableHead>
                <TableHead>{t("category")}</TableHead>
                <TableHead className="text-end">{t("stock")}</TableHead>
                <TableHead className="text-end">{t("inv_min")}</TableHead>
                <TableHead className="text-end">{t("inv_purchase")}</TableHead>
                <TableHead className="text-end">{t("ca_cat_sale")}</TableHead>
                <TableHead>{t("inv_expiration")}</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                    {fmt(t("inv_empty"), { add: t("common_add") })}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((it) => {
                  const low = it.min_quantity > 0 && Number(it.quantity) <= Number(it.min_quantity);
                  return (
                    <TableRow key={it.id}>
                      <TableCell>
                        <div className="font-medium">{it.name}</div>
                        {it.sku && <div className="text-xs text-muted-foreground">{it.sku}</div>}
                      </TableCell>
                      <TableCell>{it.category || "—"}</TableCell>
                      <TableCell
                        className={`text-end ${low ? "font-semibold text-warning-ink" : ""}`}
                      >
                        {it.quantity} {it.unit}
                      </TableCell>
                      <TableCell className="text-end text-muted-foreground">
                        {it.min_quantity}
                      </TableCell>
                      <TableCell className="text-end">
                        {it.purchase_price} {it.currency}
                      </TableCell>
                      <TableCell className="text-end">
                        {it.sale_price} {it.currency}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="text-sm">{it.expiry_date || "—"}</span>
                          {expiryBadge(it.expiry_date)}
                        </div>
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          aria-label={t("edit")}
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(it)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          aria-label={t("delete")}
                          variant="ghost"
                          size="icon"
                          onClick={() => remove(it.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing.id ? t("inv_edit_title") : t("add_product")}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <Label>{t("common_name_required")}</Label>
              <Input
                aria-label={t("common_name_required")}
                value={editing.name ?? ""}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("inv_sku")}</Label>
              <Input
                aria-label={t("inv_sku")}
                value={editing.sku ?? ""}
                onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("category")}</Label>
              <SmartCombobox
                value={editing.category ?? ""}
                onChange={(v) => setEditing({ ...editing, category: v })}
                options={categories.map((c) => ({ value: c }))}
                placeholder={t("inv_category_placeholder")}
                searchPlaceholder={t("inv_category_search")}
                createLabel={t("inv_category_add")}
              />
            </div>
            <div>
              <Label>{t("rfq_unit")}</Label>
              <SmartCombobox
                value={editing.unit ?? ""}
                onChange={(v) => setEditing({ ...editing, unit: v })}
                options={units.map((u) => ({ value: u }))}
                placeholder={t("inv_unit_placeholder")}
                searchPlaceholder={t("inv_unit_search")}
                createLabel={t("inv_unit_add")}
              />
            </div>
            <div>
              <Label>{t("currency")}</Label>
              <SmartCombobox
                value={editing.currency ?? "DZD"}
                onChange={(v) => setEditing({ ...editing, currency: v })}
                options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                allowFreeText={false}
                placeholder="DZD"
              />
            </div>
            <div>
              <Label>{t("quantity")}</Label>
              <Input
                aria-label={t("quantity")}
                type="number"
                value={editing.quantity ?? 0}
                onChange={(e) => setEditing({ ...editing, quantity: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>{t("inv_min_qty")}</Label>
              <Input
                aria-label={t("inv_min_qty")}
                type="number"
                value={editing.min_quantity ?? 0}
                onChange={(e) => setEditing({ ...editing, min_quantity: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>{t("inv_purchase_price")}</Label>
              <Input
                aria-label={t("inv_purchase_price")}
                type="number"
                step="0.01"
                value={editing.purchase_price ?? 0}
                onChange={(e) => setEditing({ ...editing, purchase_price: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>{t("inv_sale_price")}</Label>
              <Input
                aria-label={t("inv_sale_price")}
                type="number"
                step="0.01"
                value={editing.sale_price ?? 0}
                onChange={(e) => setEditing({ ...editing, sale_price: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>{t("inv_expiry_date")}</Label>
              <Input
                aria-label={t("inv_expiry_date")}
                type="date"
                value={editing.expiry_date ?? ""}
                onChange={(e) => setEditing({ ...editing, expiry_date: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("lot_number")}</Label>
              <Input
                aria-label={t("lot_number")}
                value={editing.batch_number ?? ""}
                onChange={(e) => setEditing({ ...editing, batch_number: e.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <Label>{t("supplier")}</Label>
              <SmartCombobox
                value={editing.supplier_name ?? ""}
                onChange={(v) => setEditing({ ...editing, supplier_name: v })}
                options={suppliers.map((s) => ({ value: s.name, hint: s.city ?? undefined }))}
                placeholder={t("ca_supplier_placeholder")}
                searchPlaceholder={t("ca_supplier_search")}
                createLabel={t("ca_supplier_create")}
                onCreate={async (name) => {
                  const { error } = await supabase.from("suppliers").insert({
                    name,
                    active: true,
                    owner_id: user?.id ?? null,
                  });
                  if (error) {
                    toast.error(error.message);
                    return;
                  }
                  toast.success(t("ca_supplier_added"));
                  qc.invalidateQueries({ queryKey: ["suppliers-picker"] });
                }}
              />
            </div>
            <div className="md:col-span-2">
              <Label>{t("notes")}</Label>
              <Input
                aria-label={t("notes")}
                value={editing.notes ?? ""}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={save}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
