import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatCurrency } from "@/lib/format";
import { LAB_SECTIONS, type LabSection } from "@/lib/lab/catalog-defaults";
import { catalogOrder } from "@/lib/lab/catalog-import";
import { testName } from "@/lib/lab/names";
import type { LabPanel, LabTest } from "@/lib/lab/types";

type PanelRow = LabPanel & { tests: string[] };
type Form = {
  id?: string;
  code: string;
  name_fr: string;
  name_ar: string;
  name_en: string;
  section: LabSection;
  price: string;
  active: boolean;
  tests: string[];
};

/**
 * Panels (bilans, profils) of the lab (L11): ordered as one act with its own
 * price; their parameters appear in this order on the entry sheet and the
 * report.
 */
export function PanelsEditor({ clinicId, tests }: { clinicId: string; tests: LabTest[] }) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const { data: panels = [] } = useQuery({
    queryKey: ["lab-panels", clinicId],
    queryFn: async (): Promise<PanelRow[]> => {
      const { data: rows } = await supabase
        .from("lab_panels")
        .select("*")
        .eq("clinic_id", clinicId);
      const ids = (rows ?? []).map((p) => p.id);
      const { data: links } = ids.length
        ? await supabase
            .from("lab_panel_tests")
            .select("panel_id,test_id,position")
            .in("panel_id", ids)
        : { data: [] };
      return ((rows ?? []) as LabPanel[])
        .map((p) => ({
          ...p,
          tests: (links ?? [])
            .filter((l) => l.panel_id === p.id)
            .sort((a, b) => a.position - b.position)
            .map((l) => l.test_id),
        }))
        .sort(catalogOrder<PanelRow>(LAB_SECTIONS));
    },
  });

  const testOf = (id: string) => tests.find((x) => x.id === id);
  const ordered = [...tests].sort(catalogOrder<LabTest>(LAB_SECTIONS));

  const move = (i: number, d: -1 | 1) =>
    setForm((f) => {
      if (!f) return f;
      const list = [...f.tests];
      const j = i + d;
      if (j < 0 || j >= list.length) return f;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...f, tests: list };
    });

  const save = async () => {
    if (!form) return;
    const price = Number(form.price.replace(",", "."));
    if (
      !/^[A-Za-z0-9_.-]{1,20}$/.test(form.code.trim()) ||
      !form.name_fr.trim() ||
      !form.tests.length ||
      !(price >= 0)
    ) {
      toast.error(t("panel_required"));
      return;
    }
    setSaving(true);
    const row = {
      clinic_id: clinicId,
      code: form.code.trim().toUpperCase(),
      name_fr: form.name_fr.trim(),
      name_ar: form.name_ar.trim() || null,
      name_en: form.name_en.trim() || null,
      section: form.section,
      price,
      active: form.active,
    };
    const { data: saved, error } = form.id
      ? await supabase.from("lab_panels").update(row).eq("id", form.id).select("id").single()
      : await supabase.from("lab_panels").insert(row).select("id").single();
    if (error || !saved) {
      setSaving(false);
      toast.error(error?.code === "23505" ? t("lis_code_taken") : t("lis_test_save_error"));
      return;
    }
    await supabase.from("lab_panel_tests").delete().eq("panel_id", saved.id);
    const { error: e2 } = await supabase
      .from("lab_panel_tests")
      .insert(
        form.tests.map((test_id, i) => ({ panel_id: saved.id, test_id, position: (i + 1) * 10 })),
      );
    setSaving(false);
    if (e2) {
      toast.error(t("lis_test_save_error"));
      return;
    }
    toast.success(t("lis_test_saved"));
    setForm(null);
    qc.invalidateQueries({ queryKey: ["lab-panels", clinicId] });
    qc.invalidateQueries({ queryKey: ["lab-panel-codes", clinicId] });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Layers className="size-4" /> {t("panel_title")}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t("panel_desc")}</p>
        </div>
        <Button
          size="sm"
          onClick={() =>
            setForm({
              code: "",
              name_fr: "",
              name_ar: "",
              name_en: "",
              section: "biochemistry",
              price: "0",
              active: true,
              tests: [],
            })
          }
        >
          <Plus className="size-4" /> {t("panel_new")}
        </Button>
      </CardHeader>
      <CardContent>
        {panels.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("panel_empty")}</p>
        ) : (
          <ul className="divide-y">
            {panels.map((p) => (
              <li
                key={p.id}
                className={`flex flex-wrap items-start justify-between gap-2 py-2 ${p.active ? "" : "opacity-60"}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium">
                    <span className="font-mono text-xs">{p.code}</span> {testName(p, lang)}{" "}
                    <Badge variant="secondary">{t(`lis_section_${p.section}`)}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {p.tests.map((id) => testOf(id)?.code ?? "?").join(" · ")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm">{formatCurrency(p.price, lang)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("edit")}
                    onClick={() =>
                      setForm({
                        id: p.id,
                        code: p.code,
                        name_fr: p.name_fr,
                        name_ar: p.name_ar ?? "",
                        name_en: p.name_en ?? "",
                        section: p.section as LabSection,
                        price: String(p.price),
                        active: p.active,
                        tests: p.tests,
                      })
                    }
                  >
                    <Pencil className="size-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("panel_edit") : t("panel_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["code", "lis_code", "ltr"],
                  ["price", "lis_price", "ltr"],
                  ["name_fr", "lis_name_fr", undefined],
                  ["name_ar", "lis_name_ar", "rtl"],
                  ["name_en", "lis_name_en", "ltr"],
                ] as const
              ).map(([k, label, dir]) => (
                <div key={k} className="space-y-1">
                  <Label htmlFor={`pn-${k}`}>{t(label)}</Label>
                  <Input
                    id={`pn-${k}`}
                    dir={dir}
                    value={form[k]}
                    onChange={(e) => setForm({ ...form, [k]: e.target.value })}
                  />
                </div>
              ))}
              <div className="space-y-1">
                <Label htmlFor="pn-section">{t("lis_section")}</Label>
                <Select
                  value={form.section}
                  onValueChange={(v) => setForm({ ...form, section: v as LabSection })}
                >
                  <SelectTrigger id="pn-section">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LAB_SECTIONS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {t(`lis_section_${s}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3 pt-6">
                <Switch
                  id="pn-active"
                  checked={form.active}
                  onCheckedChange={(v) => setForm({ ...form, active: v })}
                />
                <Label htmlFor="pn-active">{t("lis_active")}</Label>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="pn-add">{t("panel_tests")}</Label>
                <Select
                  value=""
                  onValueChange={(id) =>
                    !form.tests.includes(id) && setForm({ ...form, tests: [...form.tests, id] })
                  }
                >
                  <SelectTrigger id="pn-add">
                    <SelectValue placeholder={t("panel_add_test")} />
                  </SelectTrigger>
                  <SelectContent>
                    {ordered
                      .filter((x) => !form.tests.includes(x.id))
                      .map((x) => (
                        <SelectItem key={x.id} value={x.id}>
                          {x.code} — {testName(x, lang)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <ol className="divide-y rounded border">
                  {form.tests.map((id, i) => {
                    const x = testOf(id);
                    return (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-2 px-2 py-1 text-sm"
                      >
                        <span>
                          <span className="font-mono text-xs">{x?.code}</span>{" "}
                          {x ? testName(x, lang) : ""}
                        </span>
                        <span className="flex">
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t("panel_up")}
                            onClick={() => move(i, -1)}
                          >
                            <ArrowUp className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t("panel_down")}
                            onClick={() => move(i, 1)}
                          >
                            <ArrowDown className="size-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={t("panel_remove_test")}
                            onClick={() =>
                              setForm({ ...form, tests: form.tests.filter((v) => v !== id) })
                            }
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </span>
                      </li>
                    );
                  })}
                </ol>
                <p className="text-xs text-muted-foreground">{t("panel_price_hint")}</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={save} disabled={saving}>
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
