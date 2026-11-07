// /admin/billing-codes page, shared with the clinic management tabs
// (kept out of the route file so the route stays code-split).
import { useEffect, useState } from "react";
import { Code2, Plus, Loader2, Trash2 } from "lucide-react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { fmt, useI18n } from "@/lib/i18n";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { useDistinctValues } from "@/hooks/use-distinct-values";

type Code = {
  id: string;
  code: string;
  label_fr: string;
  label_ar: string | null;
  category: string | null;
  unit_price: number;
  currency: string;
  active: boolean;
};

export function AdminBillingCodes() {
  const { t } = useI18n();
  const [items, setItems] = useState<Code[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    code: "",
    label_fr: "",
    label_ar: "",
    category: "",
    unit_price: "0",
  });

  const { data: billingCats = [] } = useDistinctValues("billing_codes", "category");

  const load = async () => {
    setLoading(true);
    const { data } = await supabase.from("billing_codes").select("*").order("code");
    setItems((data ?? []) as Code[]);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    if (!form.code.trim() || !form.label_fr.trim()) {
      toast.error(t("bc_required"));
      return;
    }
    const { error } = await supabase.from("billing_codes").insert({
      code: form.code.trim(),
      label_fr: form.label_fr.trim(),
      label_ar: form.label_ar || null,
      category: form.category || null,
      unit_price: Number(form.unit_price) || 0,
      currency: "DZD",
      active: true,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("bc_created"));
    setOpen(false);
    setForm({ code: "", label_fr: "", label_ar: "", category: "", unit_price: "0" });
    load();
  };

  const toggle = async (id: string, active: boolean) => {
    await supabase.from("billing_codes").update({ active }).eq("id", id);
    load();
  };
  const remove = async (id: string) => {
    if (!confirm(t("bc_confirm_delete"))) return;
    await supabase.from("billing_codes").delete().eq("id", id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Code2 className="h-6 w-6 text-primary" /> {t("billing_codes")}
        </h1>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_item")}
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {fmt(t("billing_codes_n"), { n: items.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("rs_code")}</TableHead>
                  <TableHead>{t("bc_label_fr")}</TableHead>
                  <TableHead>{t("category")}</TableHead>
                  <TableHead>{t("common_price")}</TableHead>
                  <TableHead>{t("active")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-xs">{c.code}</TableCell>
                    <TableCell>{c.label_fr}</TableCell>
                    <TableCell className="text-xs">{c.category}</TableCell>
                    <TableCell>
                      {Number(c.unit_price).toFixed(2)} {c.currency}
                    </TableCell>
                    <TableCell>
                      <Switch
                        aria-label={t("active")}
                        checked={c.active}
                        onCheckedChange={(v) => toggle(c.id, v)}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        aria-label={t("delete")}
                        size="sm"
                        variant="ghost"
                        onClick={() => remove(c.id)}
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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("bc_new")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("rs_code")}</Label>
              <Input
                aria-label={t("rs_code")}
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="B-XXX"
              />
            </div>
            <div>
              <Label>{t("bc_label_fr")}</Label>
              <Input
                aria-label={t("bc_label_fr")}
                value={form.label_fr}
                onChange={(e) => setForm({ ...form, label_fr: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("bc_label_ar")}</Label>
              <Input
                aria-label={t("bc_label_ar")}
                value={form.label_ar}
                onChange={(e) => setForm({ ...form, label_ar: e.target.value })}
                dir="rtl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("category")}</Label>
                <SmartCombobox
                  value={form.category}
                  onChange={(v) => setForm({ ...form, category: v })}
                  options={billingCats.map((c) => ({ value: c }))}
                  placeholder={t("inv_category_placeholder")}
                  createLabel={t("inv_category_add")}
                />
              </div>
              <div>
                <Label>{t("sfe_price_dzd")}</Label>
                <Input
                  aria-label={t("sfe_price_dzd")}
                  type="number"
                  value={form.unit_price}
                  onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={create}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
