import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Printer, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { LabPicker } from "@/components/lab/LabPicker";
import { useMyLabs } from "@/hooks/use-my-labs";
import { fetchLabLetterhead } from "@/hooks/use-letterhead";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { testName } from "@/lib/lab/names";
import { pickPrinter, printHtml, type LabPrinter } from "@/lib/lab/print-jobs";
import {
  nextStatuses,
  referableTests,
  referralSlipHtml,
  type ReferralStatus,
} from "@/lib/lab/referral";
import type { LabTest } from "@/lib/lab/types";

export const Route = createFileRoute("/_authenticated/lab/referrals")({
  component: ReferralsPage,
});

type Referral = {
  id: string;
  sample_id: string;
  partner_name: string;
  partner_contact: string | null;
  test_ids: string[];
  status: ReferralStatus;
  external_ref: string | null;
  notes: string | null;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
};

type SampleLite = {
  id: string;
  sample_code: string;
  patient_name: string;
  collected_at: string;
  status: string;
};

type Form = {
  sample_id: string;
  test_ids: string[];
  partner_name: string;
  partner_contact: string;
  notes: string;
};

const STATUSES: ReferralStatus[] = ["prepared", "sent", "received", "cancelled"];

function ReferralsPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const labId = current?.id;
  const [filter, setFilter] = useState<ReferralStatus | "all">("all");
  const [form, setForm] = useState<Form | null>(null);
  const [receive, setReceive] = useState<{ id: string; ref: string } | null>(null);

  const { data: referrals = [], isLoading } = useQuery({
    queryKey: ["lab-referrals", labId],
    enabled: !!labId,
    queryFn: async (): Promise<Referral[]> => {
      const { data } = await supabase
        .from("lab_referrals")
        .select("*")
        .eq("clinic_id", labId!)
        .order("created_at", { ascending: false })
        .limit(300);
      return (data ?? []) as Referral[];
    },
  });
  const { data: samples = [] } = useQuery({
    queryKey: ["referral-samples", labId],
    enabled: !!labId,
    queryFn: async (): Promise<SampleLite[]> => {
      const { data } = await supabase
        .from("lab_samples")
        .select("id,sample_code,patient_name,collected_at,status")
        .eq("clinic_id", labId!)
        .order("created_at", { ascending: false })
        .limit(300);
      return (data ?? []) as SampleLite[];
    },
  });
  const { data: tests = [] } = useQuery({
    queryKey: ["lab-tests", labId],
    enabled: !!labId,
    queryFn: async (): Promise<LabTest[]> => {
      const { data } = await supabase
        .from("lab_tests")
        .select("*")
        .eq("clinic_id", labId!)
        .order("code");
      return (data ?? []) as LabTest[];
    },
  });
  const { data: printers = [] } = useQuery({
    queryKey: ["lab-printers", labId],
    enabled: !!labId,
    queryFn: async (): Promise<LabPrinter[]> => {
      const { data } = await supabase
        .from("lab_printers")
        .select("*")
        .eq("clinic_id", labId!)
        .eq("active", true);
      return (data ?? []) as LabPrinter[];
    },
  });
  const { data: requested = [] } = useQuery({
    queryKey: ["referral-requested", form?.sample_id],
    enabled: !!form?.sample_id,
    queryFn: async (): Promise<string[]> => {
      const { data } = await supabase
        .from("lab_sample_tests")
        .select("test_id")
        .eq("sample_id", form!.sample_id);
      return (data ?? []).map((r) => r.test_id);
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["lab-referrals", labId] });
  const sampleOf = (id: string) => samples.find((s) => s.id === id);
  const testOf = (id: string) => tests.find((x) => x.id === id);
  const fail = (message?: string) =>
    toast.error(t(/lab_err_\w+/.exec(message ?? "")?.[0] ?? "lis_test_save_error"));

  // Requested tests not yet referred; the whole catalogue when nothing was requested.
  const choices = form
    ? referableTests(
        requested.length ? requested : tests.filter((x) => x.active).map((x) => x.id),
        referrals.filter((r) => r.sample_id === form.sample_id),
      )
    : [];

  const save = async () => {
    if (!form || !labId) return;
    if (!form.sample_id || !form.test_ids.length || !form.partner_name.trim()) {
      toast.error(t("ref_required"));
      return;
    }
    const { error } = await supabase.from("lab_referrals").insert({
      clinic_id: labId,
      sample_id: form.sample_id,
      test_ids: form.test_ids,
      partner_name: form.partner_name.trim(),
      partner_contact: form.partner_contact.trim() || null,
      notes: form.notes.trim() || null,
    });
    if (error) return fail(error.message);
    setForm(null);
    refresh();
  };

  const setStatus = async (r: Referral, status: ReferralStatus, externalRef?: string) => {
    const { error } = await supabase
      .from("lab_referrals")
      .update({
        status,
        ...(externalRef !== undefined ? { external_ref: externalRef || null } : {}),
      })
      .eq("id", r.id);
    if (error) return fail(error.message);
    if (status === "sent") await printSlip(r);
    refresh();
  };

  const printSlip = async (r: Referral) => {
    const s = sampleOf(r.sample_id);
    const html = referralSlipHtml(
      {
        partner: r.partner_name,
        contact: r.partner_contact,
        sampleCode: s?.sample_code ?? "",
        patient: s?.patient_name ?? "",
        collected: s ? formatDateTime(s.collected_at, lang) : "",
        tests: r.test_ids.map((id) => {
          const x = testOf(id);
          return {
            code: x?.code ?? "",
            name: x ? testName(x, lang) : "",
            tube: x ? t(`lis_tube_${x.tube_type}`) : "",
          };
        }),
        notes: r.notes,
      },
      {
        title: t("ref_slip_title"),
        partner: t("ref_partner"),
        contact: t("ref_contact"),
        sample: t("micro_sample"),
        patient: t("patient_name"),
        collected: t("ref_collected"),
        tests: t("ref_tests"),
        notes: t("ref_notes"),
        sent_by: t("ref_sent_by"),
        received_by: t("ref_received_by"),
      },
      lang,
      await fetchLabLetterhead(labId),
    );
    const printer = pickPrinter(printers, "document");
    const res = await printHtml(printer, "document", html);
    if (res.queued && printer)
      toast.success(t("lis_print_sent").replace("{printer}", printer.name));
  };

  const shown = referrals.filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Send className="size-6 text-primary" /> {t("nav_lab_referrals")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t("ref_page_desc")}</p>
        </div>
        {current && (
          <Button
            onClick={() =>
              setForm({
                sample_id: "",
                test_ids: [],
                partner_name: "",
                partner_contact: "",
                notes: "",
              })
            }
          >
            <Plus className="size-4" /> {t("ref_new")}
          </Button>
        )}
      </div>

      <LabPicker labs={labs} current={current} onChange={setCurrent} />

      {labsLoading || isLoading ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !current ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("lis_no_lab")}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="max-w-xs space-y-1">
              <Label htmlFor="ref-filter">{t("dash_status")}</Label>
              <Select value={filter} onValueChange={(v) => setFilter(v as ReferralStatus | "all")}>
                <SelectTrigger id="ref-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("ref_all")}</SelectItem>
                  {STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {t(`ref_st_${st}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("ref_empty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("micro_sample")}</TableHead>
                      <TableHead>{t("ref_partner")}</TableHead>
                      <TableHead>{t("ref_tests")}</TableHead>
                      <TableHead>{t("dash_status")}</TableHead>
                      <TableHead>{t("bg_date")}</TableHead>
                      <TableHead className="text-end">{t("common_actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shown.map((r) => {
                      const s = sampleOf(r.sample_id);
                      return (
                        <TableRow key={r.id}>
                          <TableCell>
                            <span className="font-mono text-xs">{s?.sample_code}</span>
                            <div className="text-xs text-muted-foreground">{s?.patient_name}</div>
                          </TableCell>
                          <TableCell>
                            {r.partner_name}
                            {r.external_ref && (
                              <div className="font-mono text-xs text-muted-foreground">
                                {r.external_ref}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {r.test_ids.map((id) => testOf(id)?.code ?? "?").join(", ")}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                r.status === "received"
                                  ? "default"
                                  : r.status === "cancelled"
                                    ? "outline"
                                    : "secondary"
                              }
                            >
                              {t(`ref_st_${r.status}`)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {formatDate(r.received_at ?? r.sent_at ?? r.created_at, lang)}
                          </TableCell>
                          <TableCell className="space-x-1 text-end whitespace-nowrap">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => printSlip(r)}
                              aria-label={t("ref_print_slip")}
                              title={t("ref_print_slip")}
                            >
                              <Printer className="size-4" />
                            </Button>
                            {nextStatuses(r.status).map((st) => (
                              <Button
                                key={st}
                                size="sm"
                                variant={st === "cancelled" ? "ghost" : "outline"}
                                onClick={() =>
                                  st === "received"
                                    ? setReceive({ id: r.id, ref: r.external_ref ?? "" })
                                    : setStatus(r, st)
                                }
                              >
                                {t(`ref_to_${st}`)}
                              </Button>
                            ))}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
            <p className="text-xs text-muted-foreground">{t("ref_results_hint")}</p>
          </CardContent>
        </Card>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("ref_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="ref-sample">{t("micro_sample")}</Label>
                <Select
                  value={form.sample_id || undefined}
                  onValueChange={(v) => setForm({ ...form, sample_id: v, test_ids: [] })}
                >
                  <SelectTrigger id="ref-sample">
                    <SelectValue placeholder={t("ref_pick_sample")} />
                  </SelectTrigger>
                  <SelectContent>
                    {samples
                      .filter((s) => s.status !== "validated" && s.status !== "rejected")
                      .map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.sample_code} — {s.patient_name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              {form.sample_id && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">{t("ref_tests")}</legend>
                  {choices.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{t("ref_no_tests")}</p>
                  ) : (
                    <div className="grid max-h-48 gap-1 overflow-y-auto sm:grid-cols-2">
                      {choices.map((id) => {
                        const x = testOf(id);
                        if (!x) return null;
                        return (
                          <label key={id} className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={form.test_ids.includes(id)}
                              onCheckedChange={(c) =>
                                setForm({
                                  ...form,
                                  test_ids: c
                                    ? [...form.test_ids, id]
                                    : form.test_ids.filter((v) => v !== id),
                                })
                              }
                            />
                            <span className="font-mono text-xs">{x.code}</span> {testName(x, lang)}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </fieldset>
              )}
              <div className="space-y-1">
                <Label htmlFor="ref-partner">{t("ref_partner")}</Label>
                <Input
                  id="ref-partner"
                  value={form.partner_name}
                  onChange={(e) => setForm({ ...form, partner_name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ref-contact">{t("ref_contact")}</Label>
                <Input
                  id="ref-contact"
                  value={form.partner_contact}
                  onChange={(e) => setForm({ ...form, partner_contact: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ref-notes">{t("ref_notes")}</Label>
                <Textarea
                  id="ref-notes"
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={save}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!receive} onOpenChange={(o) => !o && setReceive(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("ref_to_received")}</DialogTitle>
          </DialogHeader>
          {receive && (
            <div className="space-y-1">
              <Label htmlFor="ref-ext">{t("ref_external_ref")}</Label>
              <Input
                id="ref-ext"
                dir="ltr"
                value={receive.ref}
                onChange={(e) => setReceive({ ...receive, ref: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">{t("ref_results_hint")}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceive(null)}>
              {t("cancel")}
            </Button>
            <Button
              onClick={async () => {
                const r = referrals.find((x) => x.id === receive?.id);
                if (r && receive) await setStatus(r, "received", receive.ref.trim());
                setReceive(null);
              }}
            >
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
