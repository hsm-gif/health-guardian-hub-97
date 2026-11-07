// /admin/label-templates page, shared with the clinic management tabs
// (kept out of the route file so the route stays code-split).
import { useEffect, useState } from "react";
import { Tag, Loader2, Eye, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt } from "@/lib/i18n";
import { printLabel, type LabelTemplate } from "@/lib/lab-pdf";

export function AdminLabelTemplates() {
  const { t, lang } = useI18n();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    width_mm: "50",
    height_mm: "30",
    fields: JSON.stringify(
      [
        { id: "qr", type: "qr", x: 2, y: 2, size: 26, source: "sample_code" },
        {
          id: "name",
          type: "text",
          x: 30,
          y: 4,
          fontSize: 8,
          source: "patient_name",
          label: "Patient",
        },
        { id: "test", type: "text", x: 30, y: 12, fontSize: 7, source: "test_type", label: "Test" },
        { id: "code", type: "text", x: 30, y: 22, fontSize: 6, source: "sample_code", label: "ID" },
      ],
      null,
      2,
    ),
    is_default: false,
  });

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("label_templates")
      .select("*")
      .order("created_at", { ascending: false });
    setItems(data ?? []);
    setLoading(false);
  };
  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    let fields: any[];
    try {
      fields = JSON.parse(form.fields);
    } catch {
      toast.error(t("lt_fields_json_invalid"));
      return;
    }
    if (!form.name.trim()) {
      toast.error(t("lt_name_required"));
      return;
    }
    if (form.is_default) {
      await supabase.from("label_templates").update({ is_default: false }).eq("is_default", true);
    }
    const { error } = await supabase.from("label_templates").insert({
      name: form.name.trim(),
      width_mm: Number(form.width_mm) || 50,
      height_mm: Number(form.height_mm) || 30,
      fields,
      is_default: form.is_default,
      active: true,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("lbl_created"));
    setOpen(false);
    load();
  };

  const setDefault = async (id: string) => {
    await supabase.from("label_templates").update({ is_default: false }).eq("is_default", true);
    await supabase.from("label_templates").update({ is_default: true }).eq("id", id);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm(t("lbl_confirm_delete"))) return;
    await supabase.from("label_templates").delete().eq("id", id);
    load();
  };

  const previewPdf = async (tpl: LabelTemplate) => {
    await printLabel(
      tpl,
      {
        sample_code: "SMP-PREVIEW-0001",
        patient_name: t("lbl_preview_patient"),
        test_type: t("lbl_preview_test"),
        collected_at: new Date().toISOString(),
      },
      lang,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Tag className="h-6 w-6 text-primary" /> {t("label_templates")}
        </h1>
        <Button onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> {t("add_item")}
        </Button>
      </div>
      {loading ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((tpl) => (
            <Card key={tpl.id}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-base">
                  <span>{tpl.name}</span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {tpl.width_mm}×{tpl.height_mm} mm
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs text-muted-foreground">
                  {fmt(t("lbl_fields_count"), { count: (tpl.fields as any[]).length })}
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    aria-label={t("default_template")}
                    checked={tpl.is_default}
                    onCheckedChange={() => setDefault(tpl.id)}
                  />
                  <span className="text-sm">{t("default_template")}</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => previewPdf(tpl as LabelTemplate)}
                  >
                    <Eye className="h-4 w-4" /> {t("label_preview")}
                  </Button>
                  <Button
                    aria-label={t("delete")}
                    size="sm"
                    variant="ghost"
                    onClick={() => remove(tpl.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("lbl_new")}</DialogTitle>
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("width_mm")}</Label>
                <Input
                  aria-label={t("width_mm")}
                  type="number"
                  value={form.width_mm}
                  onChange={(e) => setForm({ ...form, width_mm: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("height_mm")}</Label>
                <Input
                  aria-label={t("height_mm")}
                  type="number"
                  value={form.height_mm}
                  onChange={(e) => setForm({ ...form, height_mm: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>{t("fields")} (JSON)</Label>
              <Textarea
                aria-label={t("fields")}
                rows={10}
                className="font-mono text-xs"
                value={form.fields}
                onChange={(e) => setForm({ ...form, fields: e.target.value })}
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {fmt(t("lbl_sources"), {
                  sources:
                    "sample_code, patient_name, test_type, tube_color, urgency, collected_at",
                })}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                aria-label={t("default_template")}
                checked={form.is_default}
                onCheckedChange={(v) => setForm({ ...form, is_default: v })}
              />
              <span className="text-sm">{t("default_template")}</span>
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
