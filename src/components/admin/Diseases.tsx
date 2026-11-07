// /admin/diseases page, shared with the clinic management tabs
// (kept out of the route file so the route stays code-split).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export function AdminDiseasesPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name_ar: "", name_fr: "", sort_order: 0 });

  const { data = [] } = useQuery({
    queryKey: ["admin-diseases"],
    queryFn: async () => {
      const { data } = await supabase
        .from("diseases")
        .select("*")
        .order("sort_order", { ascending: true });
      return data ?? [];
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-diseases"] });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name_ar.trim() || !form.name_fr.trim()) {
      toast.error(t("error"));
      return;
    }
    const { error } = await supabase.from("diseases").insert(form);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    setForm({ name_ar: "", name_fr: "", sort_order: 0 });
    setOpen(false);
    refresh();
  };

  const toggle = async (id: string, active: boolean) => {
    await supabase.from("diseases").update({ active }).eq("id", id);
    refresh();
  };

  const remove = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("diseases").delete().eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("manage_diseases")}</h1>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_disease")}
        </Button>
      </div>

      <div className="grid gap-3">
        {data.map((d) => (
          <Card key={d.id} className="flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary-soft p-2 text-primary">
                <Stethoscope className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold">{lang === "ar" ? d.name_ar : d.name_fr}</p>
                <p className="text-sm text-muted-foreground">
                  {lang === "ar" ? d.name_fr : d.name_ar}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                aria-label={t("active")}
                checked={d.active}
                onCheckedChange={(v) => toggle(d.id, v)}
              />
              <Button
                aria-label={t("delete")}
                variant="ghost"
                size="icon"
                onClick={() => remove(d.id)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("add_disease")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label>{t("name_ar")}</Label>
              <Input
                aria-label={t("name_ar")}
                required
                value={form.name_ar}
                onChange={(e) => setForm({ ...form, name_ar: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("name_fr")}</Label>
              <Input
                aria-label={t("name_fr")}
                required
                value={form.name_fr}
                onChange={(e) => setForm({ ...form, name_fr: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("sort_order")}</Label>
              <Input
                aria-label={t("sort_order")}
                type="number"
                value={form.sort_order}
                onChange={(e) => setForm({ ...form, sort_order: Number(e.target.value) })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button type="submit">{t("save")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
