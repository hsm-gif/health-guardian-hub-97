import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  TestTube,
  QrCode,
  Printer,
  Plus,
  Loader2,
  UserPlus,
  FileCheck2,
  Receipt,
  Ticket,
  Microscope,
} from "lucide-react";
import { LabResultsDialog } from "@/components/lab/LabResultsDialog";
import { MicroDialog } from "@/components/lab/MicroDialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n, fmt } from "@/lib/i18n";
import {
  newSampleCode,
  printLabel as printSampleLabel,
  qrDataUrl,
  type LabelTemplate,
} from "@/lib/lab-pdf";
import { codeLabel } from "@/lib/status-labels";
import { LabPicker } from "@/components/lab/LabPicker";
import { TubeDot } from "@/components/lab/TubeDot";
import { TestPicker } from "@/components/lab/TestPicker";
import { requestedRows, type PanelWithTests, type TestSelection } from "@/lib/lab/catalog-import";
import { useMyLabs } from "@/hooks/use-my-labs";
import { testName } from "@/lib/lab/names";
import type { LabPanel, LabTest } from "@/lib/lab/types";
import { pickPrinter, printTicket, printTubeLabel, type LabPrinter } from "@/lib/lab/print-jobs";
import { formatDate, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/lab/samples")({
  component: LabSamplesPage,
});

type Sample = {
  id: string;
  sample_code: string;
  patient_name: string;
  patient_id: string | null;
  clinic_id: string | null;
  test_type: string;
  tube_color: string | null;
  urgency: string;
  status: string;
  collected_at: string;
  notes: string | null;
};

// Statuses a technician sets by hand; "validated" only comes from the
// biologist's signature (migration 20261016160000_lab_security.sql).
const MANUAL_STATUSES = ["collected", "received", "in_progress", "analyzed", "rejected"] as const;

type PatientLite = {
  id: string;
  full_name: string;
  phone: string | null;
  date_of_birth: string | null;
  gender: string | null;
};

function LabSamplesPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { labs, current: currentLab, setCurrent: setCurrentLab } = useMyLabs();
  const [catalog, setCatalog] = useState<LabTest[]>([]);
  const [selection, setSelection] = useState<TestSelection>({ tests: [], panels: [] });
  const [panels, setPanels] = useState<PanelWithTests[]>([]);
  const [printers, setPrinters] = useState<LabPrinter[]>([]);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [templates, setTemplates] = useState<LabelTemplate[]>([]);
  const [patients, setPatients] = useState<PatientLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [qrFor, setQrFor] = useState<Sample | null>(null);
  const [qrImage, setQrImage] = useState<string>("");
  const [resultsFor, setResultsFor] = useState<Sample | null>(null);
  const [microFor, setMicroFor] = useState<Sample | null>(null);
  const [newPatientOpen, setNewPatientOpen] = useState(false);
  const [savingPatient, setSavingPatient] = useState(false);
  const [newPatient, setNewPatient] = useState({
    full_name: "",
    phone: "",
    date_of_birth: "",
    gender: "",
    address: "",
  });

  const [form, setForm] = useState({
    patient_id: "",
    patient_name: "",
    test_type: "Biochimie",
    tube_color: "Rouge",
    urgency: "normal",
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: s }, { data: tpl }, { data: p }] = await Promise.all([
      supabase.from("lab_samples").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("label_templates").select("*").eq("active", true),
      // Identity only (secret médical): patients of the lab's own samples.
      supabase
        .from("lab_patients")
        .select("id, full_name, phone, date_of_birth, gender")
        .order("full_name"),
    ]);
    setSamples((s ?? []) as Sample[]);
    setTemplates((tpl ?? []) as unknown as LabelTemplate[]);
    setPatients((p ?? []) as PatientLite[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  // Catalogue of the current lab, for the tests requested on a new sample.
  useEffect(() => {
    if (!currentLab) return;
    supabase
      .from("lab_tests")
      .select("*")
      .eq("clinic_id", currentLab.id)
      .eq("active", true)
      .order("code")
      .then(({ data }) => setCatalog((data ?? []) as LabTest[]));
    // Panels (bilans) of the lab with their parameters in report order.
    void (async () => {
      const { data: rows } = await supabase
        .from("lab_panels")
        .select("*")
        .eq("clinic_id", currentLab.id)
        .eq("active", true)
        .order("code");
      const ids = (rows ?? []).map((p) => p.id);
      const { data: links } = ids.length
        ? await supabase
            .from("lab_panel_tests")
            .select("panel_id,test_id,position")
            .in("panel_id", ids)
        : { data: [] };
      setPanels(
        ((rows ?? []) as LabPanel[]).map((p) => ({
          ...p,
          tests: (links ?? [])
            .filter((l) => l.panel_id === p.id)
            .sort((a, b) => a.position - b.position)
            .map((l) => l.test_id),
        })),
      );
    })();
    supabase
      .from("lab_printers")
      .select("*")
      .eq("clinic_id", currentLab.id)
      .eq("active", true)
      .then(({ data }) => setPrinters((data ?? []) as LabPrinter[]));
  }, [currentLab]);

  const requested = requestedRows(selection, panels);
  const chosen = catalog.filter((x) => requested.some((r) => r.test_id === x.id));
  const tubes = [...new Set(chosen.map((x) => x.tube_type))];

  const defaultTemplate = useMemo(
    () => templates.find((tpl) => tpl.is_default) ?? templates[0],
    [templates],
  );

  const createPatient = async () => {
    if (!newPatient.full_name.trim()) {
      toast.error(t("tc_err_patient_name"));
      return;
    }
    if (!user?.id) {
      toast.error(t("lab_user_unknown"));
      return;
    }
    setSavingPatient(true);
    const { data, error } = await supabase
      .from("patients")
      .insert({
        full_name: newPatient.full_name.trim(),
        phone: newPatient.phone.trim() || null,
        date_of_birth: newPatient.date_of_birth || null,
        gender: newPatient.gender || null,
        address: newPatient.address.trim() || null,
        doctor_id: user.id,
      })
      .select("id, full_name, phone, date_of_birth, gender")
      .single();
    setSavingPatient(false);
    if (error || !data) {
      toast.error(error?.message ?? t("error"));
      return;
    }
    toast.success(t("lab_patient_saved"));
    setPatients((prev) =>
      [...prev, data as PatientLite].sort((a, b) => a.full_name.localeCompare(b.full_name)),
    );
    setForm((f) => ({ ...f, patient_id: data.id, patient_name: data.full_name }));
    setNewPatient({ full_name: "", phone: "", date_of_birth: "", gender: "", address: "" });
    setNewPatientOpen(false);
  };

  const create = async () => {
    if (!form.patient_id || !form.patient_name) {
      toast.error(t("lab_select_patient"));
      return;
    }
    if (!form.test_type.trim()) {
      toast.error(t("lab_test_type_required"));
      return;
    }
    setSaving(true);
    const { data: created, error } = await supabase
      .from("lab_samples")
      .insert({
        sample_code: newSampleCode(),
        patient_id: form.patient_id,
        patient_name: form.patient_name,
        test_type: form.test_type,
        tube_color: form.tube_color,
        urgency: form.urgency,
        notes: form.notes || null,
        technician_id: user?.id ?? null,
        clinic_id: currentLab?.id ?? null,
      })
      .select("id")
      .single();
    if (!error && created && requested.length) {
      const { error: testsError } = await supabase
        .from("lab_sample_tests")
        .insert(requested.map((r) => ({ sample_id: created.id, ...r })));
      if (testsError) toast.error(t("lis_tests_not_saved"));
    }
    setSaving(false);
    if (error) {
      toast.error(t("lab_err_not_allowed"));
      return;
    }
    setSelection({ tests: [], panels: [] });
    toast.success(t("lab_sample_saved"));
    setOpen(false);
    setForm({
      patient_id: "",
      patient_name: "",
      test_type: "Biochimie",
      tube_color: "Rouge",
      urgency: "normal",
      notes: "",
    });
    load();
  };

  // Tests requested for a sample, as catalogue rows.
  const testsOf = async (s: Sample): Promise<LabTest[]> => {
    const { data } = await supabase
      .from("lab_sample_tests")
      .select("test_id")
      .eq("sample_id", s.id);
    const ids = (data ?? []).map((r) => r.test_id);
    return catalog.filter((x) => ids.includes(x.id));
  };

  const reportPrint = (
    res: { queued: boolean; warnings: string[] },
    printer: LabPrinter | null,
  ) => {
    if (res.queued && printer) toast.success(fmt(t("lis_print_sent"), { printer: printer.name }));
    if (res.warnings.includes("barcode_narrow") || res.warnings.includes("barcode_too_long")) {
      toast.warning(t("lis_barcode_warning"));
    }
  };

  const printLabel = async (s: Sample) => {
    const printer = pickPrinter(printers, "label");
    if (printer) {
      try {
        const tests = await testsOf(s);
        const p = patients.find((x) => x.id === s.patient_id);
        const tubes = [...new Set(tests.map((x) => x.tube_type))];
        const res = await printTubeLabel(
          printer,
          {
            sampleCode: s.sample_code,
            patientName: s.patient_name,
            identityLine: [
              p?.date_of_birth ? formatDate(p.date_of_birth, lang) : "",
              p?.gender === "male" ? "M" : p?.gender === "female" ? "F" : "",
            ]
              .filter(Boolean)
              .join(" · "),
            testsLine: tests.map((x) => x.code).join(" "),
            tubeLine: tubes.map((tb) => t(`lis_tube_short_${tb}`)).join(" + "),
            urgent: s.urgency === "urgent",
            urgentText: t("lis_urgent_short"),
            collectedLine: formatDateTime(s.collected_at, lang),
          },
          lang,
        );
        reportPrint(res, printer);
      } catch (e) {
        toast.error(e instanceof Error ? t(e.message) : t("error"));
      }
      return;
    }
    if (!defaultTemplate) {
      toast.error(t("lab_no_label_template"));
      return;
    }
    await printSampleLabel(defaultTemplate, s, lang);
  };

  const printReceipt = async (s: Sample) => {
    const printer = pickPrinter(printers, "ticket");
    try {
      const tests = await testsOf(s);
      const res = await printTicket(
        printer,
        "receipt",
        [
          { type: "text", text: currentLab?.name ?? "", bold: true, align: "center", size: 30 },
          { type: "text", text: formatDateTime(new Date(), lang), align: "center", size: 22 },
          { type: "rule" },
          { type: "text", text: t("lis_receipt_title"), bold: true, align: "center" },
          { type: "text", text: s.patient_name, bold: true },
          { type: "text", text: `${t("sample_code")} : ${s.sample_code}` },
          ...tests.map((x) => ({
            type: "text" as const,
            text: `• ${testName(x, lang)}`,
            size: 22,
          })),
          { type: "rule" },
          { type: "qr", value: s.sample_code, size: 150 },
          { type: "text", text: t("lis_receipt_footer"), align: "center", size: 20 },
        ],
        lang,
        s.sample_code,
      );
      reportPrint(res, printer);
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    }
  };

  const printWaitingTicket = async () => {
    if (!currentLab) return;
    const printer = pickPrinter(printers, "ticket");
    const { data: n, error } = await supabase.rpc("next_lab_ticket_number", {
      _clinic_id: currentLab.id,
    });
    if (error || n === null) {
      toast.error(t("lab_err_not_allowed"));
      return;
    }
    try {
      const res = await printTicket(
        printer,
        "ticket",
        [
          { type: "text", text: currentLab.name, bold: true, align: "center", size: 30 },
          { type: "rule" },
          { type: "text", text: t("lis_waiting_ticket"), align: "center" },
          { type: "big", text: String(n) },
          { type: "text", text: formatDateTime(new Date(), lang), align: "center", size: 22 },
          { type: "space", size: 8 },
          { type: "text", text: t("lis_waiting_footer"), align: "center", size: 22 },
        ],
        lang,
        String(n),
      );
      reportPrint(res, printer);
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    }
  };

  const showQr = async (s: Sample) => {
    setQrFor(s);
    setQrImage(await qrDataUrl(s.sample_code, 300));
  };

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("lab_samples").update({ status }).eq("id", id);
    if (error) {
      toast.error(t("lab_err_not_allowed"));
      return;
    }
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <TestTube className="h-6 w-6 text-primary" /> {t("lab_samples")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("lab_samples_title")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {currentLab && (
            <Button variant="outline" onClick={printWaitingTicket}>
              <Ticket className="h-4 w-4" /> {t("lis_waiting_ticket")}
            </Button>
          )}
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {t("new_sample")}
          </Button>
        </div>
      </div>

      <LabPicker labs={labs} current={currentLab} onChange={setCurrentLab} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {fmt(t("lab_samples_count"), { n: samples.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
          ) : samples.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("no_samples")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sample_code")}</TableHead>
                  <TableHead>{t("patient_name")}</TableHead>
                  <TableHead>{t("test_type")}</TableHead>
                  <TableHead>{t("urgency")}</TableHead>
                  <TableHead>{t("dash_status")}</TableHead>
                  <TableHead className="text-end">{t("common_actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {samples.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-mono text-xs">{s.sample_code}</TableCell>
                    <TableCell>{s.patient_name}</TableCell>
                    <TableCell>{codeLabel(t, "lab_tt_", s.test_type)}</TableCell>
                    <TableCell>
                      <Badge variant={s.urgency === "urgent" ? "destructive" : "secondary"}>
                        {t(s.urgency)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {s.status === "validated" ? (
                        <Badge variant="outline">{t("lab_st_validated")}</Badge>
                      ) : (
                        <Select value={s.status} onValueChange={(v) => updateStatus(s.id, v)}>
                          <SelectTrigger aria-label={t("tx_status")} className="h-8 w-40">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {MANUAL_STATUSES.map((st) => (
                              <SelectItem key={st} value={st}>
                                {t(`lab_st_${st}`)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </TableCell>
                    <TableCell className="space-x-1 text-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setResultsFor(s)}
                        title={t("lab_results_signature")}
                      >
                        <FileCheck2 className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setMicroFor(s)}
                        aria-label={t("micro_title")}
                        title={t("micro_title")}
                      >
                        <Microscope className="h-4 w-4" />
                      </Button>
                      <Button
                        aria-label={t("a11y_qr_code")}
                        size="sm"
                        variant="ghost"
                        onClick={() => showQr(s)}
                      >
                        <QrCode className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => printLabel(s)}
                        aria-label={t("lis_print_label")}
                        title={t("lis_print_label")}
                      >
                        <Printer className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => printReceipt(s)}
                        aria-label={t("lis_print_receipt")}
                        title={t("lis_print_receipt")}
                      >
                        <Receipt className="h-4 w-4" />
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
            <DialogTitle>{t("new_sample")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("patient_name")}</Label>
              <div className="flex gap-2">
                <Select
                  value={form.patient_id}
                  onValueChange={(v) => {
                    const p = patients.find((p) => p.id === v);
                    setForm({ ...form, patient_id: v, patient_name: p?.full_name ?? "" });
                  }}
                >
                  <SelectTrigger aria-label={t("patient_name")} className="flex-1">
                    <SelectValue placeholder={t("lab_select_patient_placeholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {patients.length === 0 ? (
                      <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                        {t("lab_no_patients")}
                      </div>
                    ) : (
                      patients.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.full_name}
                          {p.phone ? ` — ${p.phone}` : ""}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setNewPatientOpen(true)}
                  title={t("lab_new_patient")}
                >
                  <UserPlus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("test_type")}</Label>
                <Select
                  value={form.test_type}
                  onValueChange={(v) => setForm({ ...form, test_type: v })}
                >
                  <SelectTrigger aria-label={t("test_type")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Biochimie">{t("lab_tt_Biochimie")}</SelectItem>
                    <SelectItem value="Hématologie">{t("lab_tt_Hématologie")}</SelectItem>
                    <SelectItem value="Sérologie">{t("lab_tt_Sérologie")}</SelectItem>
                    <SelectItem value="PCR">PCR</SelectItem>
                    <SelectItem value="Hormonologie">{t("lab_tt_Hormonologie")}</SelectItem>
                    <SelectItem value="Microbiologie">{t("lab_tt_Microbiologie")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("tube_color")}</Label>
                <Select
                  value={form.tube_color}
                  onValueChange={(v) => setForm({ ...form, tube_color: v })}
                >
                  <SelectTrigger aria-label={t("tube_color")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Rouge">{t("lab_tube_Rouge")}</SelectItem>
                    <SelectItem value="Violet">{t("lab_tube_Violet")}</SelectItem>
                    <SelectItem value="Vert">{t("lab_tube_Vert")}</SelectItem>
                    <SelectItem value="Bleu">{t("lab_tube_Bleu")}</SelectItem>
                    <SelectItem value="Gris">{t("lab_tube_Gris")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>{t("urgency")}</Label>
              <Select value={form.urgency} onValueChange={(v) => setForm({ ...form, urgency: v })}>
                <SelectTrigger aria-label={t("urgency")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">{t("normal")}</SelectItem>
                  <SelectItem value="urgent">{t("urgent")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {catalog.length > 0 && (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t("lis_requested_tests")}</legend>
                <TestPicker
                  catalog={catalog}
                  panels={panels}
                  value={selection}
                  onChange={setSelection}
                />
                {tubes.length > 0 && (
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {t("lis_tubes_to_draw")}
                    {tubes.map((tb) => (
                      <span key={tb} className="inline-flex items-center gap-1">
                        <TubeDot type={tb} /> {t(`lis_tube_${tb}`)}
                      </span>
                    ))}
                  </p>
                )}
              </fieldset>
            )}
            <div>
              <Label>{t("notes")}</Label>
              <Textarea
                aria-label={t("notes")}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={create} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!qrFor} onOpenChange={(o) => !o && setQrFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{qrFor?.sample_code}</DialogTitle>
          </DialogHeader>
          {qrImage && <img src={qrImage} alt="QR" className="mx-auto" />}
          <p className="text-center text-sm text-muted-foreground">
            {qrFor?.patient_name} — {qrFor?.test_type}
          </p>
        </DialogContent>
      </Dialog>

      <Dialog open={newPatientOpen} onOpenChange={setNewPatientOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("lab_new_patient")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("cart_full_name")}</Label>
              <Input
                aria-label={t("cart_full_name")}
                value={newPatient.full_name}
                onChange={(e) => setNewPatient({ ...newPatient, full_name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("phone")}</Label>
                <Input
                  aria-label={t("phone")}
                  value={newPatient.phone}
                  onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("date_of_birth")}</Label>
                <Input
                  aria-label={t("date_of_birth")}
                  type="date"
                  value={newPatient.date_of_birth}
                  onChange={(e) => setNewPatient({ ...newPatient, date_of_birth: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>{t("lab_gender")}</Label>
              <Select
                value={newPatient.gender}
                onValueChange={(v) => setNewPatient({ ...newPatient, gender: v })}
              >
                <SelectTrigger aria-label={t("lab_gender")}>
                  <SelectValue placeholder="--" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">{t("male")}</SelectItem>
                  <SelectItem value="female">{t("female")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("address")}</Label>
              <Textarea
                aria-label={t("address")}
                value={newPatient.address}
                onChange={(e) => setNewPatient({ ...newPatient, address: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNewPatientOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={createPatient} disabled={savingPatient}>
              {savingPatient && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {microFor && (
        <MicroDialog sample={microFor} printers={printers} onClose={() => setMicroFor(null)} />
      )}
      {resultsFor && (
        <LabResultsDialog
          sampleId={resultsFor.id}
          sampleCode={resultsFor.sample_code}
          open={!!resultsFor}
          onClose={() => setResultsFor(null)}
        />
      )}
    </div>
  );
}
