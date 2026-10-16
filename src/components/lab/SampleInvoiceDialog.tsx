import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { LabPicker } from "@/components/lab/LabPicker";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { fmt, useI18n } from "@/lib/i18n";
import { newInvoiceNumber } from "@/lib/lab-pdf";
import {
  billableActs,
  invoiceFromTests,
  PAYERS,
  type BillableTest,
  type Payer,
} from "@/lib/lab/billing";
import { testName } from "@/lib/lab/names";

type SampleLite = {
  id: string;
  sample_code: string;
  patient_name: string;
  patient_id: string | null;
};
type TestLite = {
  id: string;
  code: string;
  name_fr: string;
  name_ar: string | null;
  name_en: string | null;
  price: number;
};

/**
 * Invoice of a sample (L10): one line per requested test at its catalogue
 * price, with the payer and the coverage rate of the agreement. The rate is
 * entered for each invoice; the database recomputes the shares.
 */
export function SampleInvoiceDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { labs, current, setCurrent } = useMyLabs();
  const labId = current?.id;
  const [sampleId, setSampleId] = useState("");
  const [payer, setPayer] = useState<Payer>("self");
  const [payerName, setPayerName] = useState("");
  const [insured, setInsured] = useState("");
  const [percent, setPercent] = useState("");
  const [saving, setSaving] = useState(false);

  // Samples of the lab not yet billed (an invoice not cancelled).
  const { data: samples = [], isLoading } = useQuery({
    queryKey: ["billable-samples", labId],
    enabled: !!labId,
    queryFn: async (): Promise<SampleLite[]> => {
      const { data: rows } = await supabase
        .from("lab_samples")
        .select("id,sample_code,patient_name,patient_id")
        .eq("clinic_id", labId!)
        .neq("status", "rejected")
        .order("created_at", { ascending: false })
        .limit(200);
      const ids = (rows ?? []).map((s) => s.id);
      if (!ids.length) return [];
      const { data: billed } = await supabase
        .from("invoices")
        .select("sample_id")
        .in("sample_id", ids)
        .neq("status", "cancelled");
      const taken = new Set((billed ?? []).map((b) => b.sample_id));
      return (rows ?? []).filter((s) => !taken.has(s.id));
    },
  });
  const { data: tests = [] } = useQuery({
    queryKey: ["billable-tests", sampleId, lang],
    enabled: !!sampleId,
    // One act per panel at its price, then each test ordered alone (L11).
    queryFn: async (): Promise<BillableTest[]> => {
      const { data: req } = await supabase
        .from("lab_sample_tests")
        .select("test_id,panel_id")
        .eq("sample_id", sampleId);
      const rows = req ?? [];
      if (!rows.length) return [];
      const panelIds = [...new Set(rows.map((r) => r.panel_id).filter((v): v is string => !!v))];
      const [{ data: tl }, { data: pl }] = await Promise.all([
        supabase
          .from("lab_tests")
          .select("id,code,name_fr,name_ar,name_en,price")
          .in(
            "id",
            rows.map((r) => r.test_id),
          ),
        panelIds.length
          ? supabase
              .from("lab_panels")
              .select("id,code,name_fr,name_ar,name_en,price")
              .in("id", panelIds)
          : Promise.resolve({ data: [] as TestLite[] }),
      ]);
      const named = (x: TestLite) => ({
        id: x.id,
        code: x.code,
        name: testName(x, lang),
        price: Number(x.price),
      });
      return billableActs(
        rows,
        ((tl ?? []) as TestLite[]).map(named),
        ((pl ?? []) as TestLite[]).map(named),
      );
    },
  });

  const rate = payer === "self" ? 0 : Number(percent.replace(",", "."));
  const draft = invoiceFromTests(tests, payer, Number.isFinite(rate) ? rate : 0);
  const sample = samples.find((s) => s.id === sampleId);

  const save = async () => {
    if (!sample || !labId) return;
    if (!tests.length) {
      toast.error(t("inv_no_tests"));
      return;
    }
    if (payer !== "self" && (!percent.trim() || !Number.isFinite(rate) || rate < 0 || rate > 100)) {
      toast.error(t("inv_rate_required"));
      return;
    }
    setSaving(true);
    try {
      let phone: string | null = null;
      if (sample.patient_id) {
        const { data: p } = await supabase
          .from("lab_patients")
          .select("phone")
          .eq("id", sample.patient_id)
          .maybeSingle();
        phone = p?.phone ?? null;
      }
      const { data: inv, error } = await supabase
        .from("invoices")
        .insert({
          invoice_number: newInvoiceNumber(),
          patient_name: sample.patient_name,
          patient_id: sample.patient_id,
          patient_phone: phone,
          sample_id: sample.id,
          subtotal: draft.subtotal,
          tax: 0,
          total: draft.total,
          currency: "DZD",
          status: "pending",
          created_by: user?.id ?? null,
          payer,
          payer_name: payerName.trim() || null,
          insured_number: insured.trim() || null,
          coverage_percent: draft.coverage_percent,
        })
        .select("id")
        .single();
      if (error || !inv) throw new Error(error?.message);
      const { error: e2 } = await supabase
        .from("invoice_items")
        .insert(draft.items.map((it) => ({ ...it, invoice_id: inv.id })));
      if (e2) throw new Error(e2.message);
      toast.success(t("lab_inv_created"));
      onCreated();
    } catch (e) {
      const key = /lab_err_\w+/.exec(e instanceof Error ? e.message : "")?.[0];
      toast.error(key ? t(key) : t("error"));
    } finally {
      setSaving(false);
    }
  };

  const money = (n: number) => `${n.toFixed(2)} DZD`;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("inv_from_sample")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <LabPicker labs={labs} current={current} onChange={setCurrent} />
          <div className="space-y-1">
            <Label htmlFor="si-sample">{t("micro_sample")}</Label>
            <Select value={sampleId || undefined} onValueChange={setSampleId}>
              <SelectTrigger id="si-sample">
                <SelectValue placeholder={isLoading ? "…" : t("ref_pick_sample")} />
              </SelectTrigger>
              <SelectContent>
                {samples.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.sample_code} — {s.patient_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {sampleId && (
            <ul className="divide-y rounded border text-sm">
              {draft.items.length === 0 ? (
                <li className="p-2 text-muted-foreground">{t("inv_no_tests")}</li>
              ) : (
                draft.items.map((it) => (
                  <li key={it.code} className="flex justify-between gap-2 p-2">
                    <span>
                      <span className="font-mono text-xs">{it.code}</span> {it.label}
                    </span>
                    <bdi>{money(it.line_total)}</bdi>
                  </li>
                ))
              )}
            </ul>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="si-payer">{t("inv_payer")}</Label>
              <Select value={payer} onValueChange={(v) => setPayer(v as Payer)}>
                <SelectTrigger id="si-payer">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYERS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(`inv_payer_${p}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {payer !== "self" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="si-rate">{t("inv_rate")}</Label>
                  <Input
                    id="si-rate"
                    dir="ltr"
                    inputMode="decimal"
                    value={percent}
                    onChange={(e) => setPercent(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="si-insured">{t("inv_insured_number")}</Label>
                  <Input
                    id="si-insured"
                    dir="ltr"
                    value={insured}
                    onChange={(e) => setInsured(e.target.value)}
                  />
                </div>
                {(payer === "mutual" || payer === "other") && (
                  <div className="space-y-1">
                    <Label htmlFor="si-payer-name">{t("inv_payer_name")}</Label>
                    <Input
                      id="si-payer-name"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                    />
                  </div>
                )}
              </>
            )}
          </div>
          {payer !== "self" && (
            <p className="text-xs text-muted-foreground">{t("inv_rate_hint")}</p>
          )}
          <div className="space-y-1 rounded bg-muted p-3 text-sm">
            <div className="flex justify-between font-semibold">
              <span>{t("total")}</span>
              <bdi>{money(draft.total)}</bdi>
            </div>
            {payer !== "self" && (
              <>
                <div className="flex justify-between">
                  <span>{fmt(t("inv_payer_share_of"), { payer: t(`inv_payer_${payer}`) })}</span>
                  <bdi>{money(draft.payer_amount)}</bdi>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>{t("doc_patient_share")}</span>
                  <bdi>{money(draft.patient_amount)}</bdi>
                </div>
              </>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={save} disabled={saving || !sampleId || !tests.length}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
