import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { CURRENCY_OPTIONS } from "@/hooks/use-distinct-values";
import { useI18n, fmt } from "@/lib/i18n";
import type { Pkg } from "./types";

export function PackagesTab() {
  const { t } = useI18n();
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    duration_days: 7,
    impressions: 1000,
    price: 2000,
    currency: "DZD",
    sort_order: 0,
  });

  const reload = async () => {
    const { data } = await supabase.from("ad_packages").select("*").order("sort_order");
    setPkgs((data ?? []) as Pkg[]);
    setLoading(false);
  };
  useEffect(() => {
    reload();
  }, []);

  const submit = async () => {
    const { error } = await supabase.from("ad_packages").insert({
      name: form.name,
      description: form.description || null,
      duration_days: form.duration_days,
      impressions: form.impressions,
      price: form.price,
      currency: form.currency,
      sort_order: form.sort_order,
    });
    if (error) return toast.error(error.message);
    toast.success(t("ads_package_created"));
    setOpen(false);
    reload();
  };

  const toggle = async (p: Pkg) => {
    await supabase.from("ad_packages").update({ active: !p.active }).eq("id", p.id);
    reload();
  };
  const remove = async (id: string) => {
    if (!confirm(t("sm_confirm_delete"))) return;
    await supabase.from("ad_packages").delete().eq("id", id);
    reload();
  };

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" /> {t("sp_package")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("ads_new_package")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("common_name")}</Label>
                <Input
                  aria-label={t("common_name")}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("description")}</Label>
                <Textarea
                  aria-label={t("description")}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>{t("ads_duration_days")}</Label>
                  <Input
                    aria-label={t("ads_duration_days")}
                    type="number"
                    value={form.duration_days}
                    onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("ads_views_included")}</Label>
                  <Input
                    aria-label={t("ads_views_included")}
                    type="number"
                    value={form.impressions}
                    onChange={(e) => setForm({ ...form, impressions: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("common_price")}</Label>
                  <Input
                    aria-label={t("common_price")}
                    type="number"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("currency")}</Label>
                  <SmartCombobox
                    value={form.currency}
                    onChange={(v) => setForm({ ...form, currency: v })}
                    options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                    allowFreeText={false}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={submit}>{t("rfq_create")}</Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pkgs.map((p) => (
          <Card key={p.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between">
                <div className="font-semibold">{p.name}</div>
                <Badge variant={p.active ? "default" : "secondary"}>
                  {p.active ? "actif" : "inactif"}
                </Badge>
              </div>
              {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
              <div className="text-2xl font-bold">
                {p.price.toLocaleString()} {p.currency}
              </div>
              <div className="text-xs text-muted-foreground">
                {fmt(t("sp_days_views"), {
                  days: p.duration_days,
                  views: p.impressions.toLocaleString(),
                })}
              </div>
              <div className="flex items-center justify-between pt-2">
                <Switch
                  aria-label={t("active")}
                  checked={p.active}
                  onCheckedChange={() => toggle(p)}
                />
                <Button
                  aria-label={t("delete")}
                  size="sm"
                  variant="ghost"
                  onClick={() => remove(p.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
