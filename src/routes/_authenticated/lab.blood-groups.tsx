import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  CreditCard,
  Droplet,
  FileText,
  Loader2,
  Plus,
  ShieldX,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { qrDataUrl } from "@/lib/lab-pdf";
import {
  BLOOD_CARD_LABEL_KEYS,
  bloodCardHtml,
  bloodGroupA4Html,
  groupShort,
  phenotypeText,
  type BloodGroupCard,
  type Sign,
} from "@/lib/lab/blood-group";
import { pickPrinter, printHtml, type LabPrinter } from "@/lib/lab/print-jobs";

export const Route = createFileRoute("/_authenticated/lab/blood-groups")({
  component: BloodGroupsPage,
});

type Determination = {
  id: string;
  sample_id: string;
  abo: BloodGroupCard["abo"];
  rhd: BloodGroupCard["rhd"];
  rh_c_upper: Sign;
  rh_c: Sign;
  rh_e_upper: Sign;
  rh_e: Sign;
  kel1: Sign;
  antibody_screen: "neg" | "pos" | null;
  antibody_identity: string | null;
  technique: string;
  reagent_lot: string | null;
  second_reader_name: string | null;
  performed_at: string;
  status: "draft" | "validated" | "cancelled";
};

type Card = BloodGroupCard & {
  id: string;
  clinic_id: string;
  issued_by: string;
  determination_ids: string[];
};

type Form = {
  sample_id: string;
  abo: string;
  rhd: string;
  rh_c_upper: string;
  rh_c: string;
  rh_e_upper: string;
  rh_e: string;
  kel1: string;
  antibody_screen: string;
  antibody_identity: string;
  technique: string;
  reagent_lot: string;
  second_reader_name: string;
  notes: string;
};

const EMPTY: Form = {
  sample_id: "",
  abo: "",
  rhd: "",
  rh_c_upper: "",
  rh_c: "",
  rh_e_upper: "",
  rh_e: "",
  kel1: "",
  antibody_screen: "",
  antibody_identity: "",
  technique: "automated",
  reagent_lot: "",
  second_reader_name: "",
  notes: "",
};

const ANTIGENS = [
  ["rh_c_upper", "C"],
  ["rh_c", "c"],
  ["rh_e_upper", "E"],
  ["rh_e", "e"],
  ["kel1", "K"],
] as const;

function BloodGroupsPage() {
  const { t, lang } = useI18n();
  const { roles } = useAuth();
  const isBiologist = roles.includes("lab_biologist");
  const qc = useQueryClient();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const [patientId, setPatientId] = useState("");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [reasonFor, setReasonFor] = useState<{ kind: "det" | "card"; id: string } | null>(null);
  const [reason, setReason] = useState("");

  const labels = useMemo(
    () => Object.fromEntries(BLOOD_CARD_LABEL_KEYS.map((k) => [k, t(k)])),
    [t],
  );

  const { data: patients = [] } = useQuery({
    queryKey: ["lab-patients"],
    queryFn: async () => {
      const { data } = await supabase
        .from("lab_patients")
        .select("id, full_name, date_of_birth, gender")
        .order("full_name");
      return (data ?? []) as {
        id: string;
        full_name: string;
        date_of_birth: string | null;
        gender: string | null;
      }[];
    },
  });
  const shown = patients.filter((p) =>
    p.full_name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const patient = patients.find((p) => p.id === patientId) ?? null;

  const labId = current?.id;
  const enabled = !!labId && !!patientId;
  const { data: samples = [] } = useQuery({
    queryKey: ["bg-samples", labId, patientId],
    enabled,
    queryFn: async () => {
      const { data } = await supabase
        .from("lab_samples")
        .select("id, sample_code, collected_at")
        .eq("clinic_id", labId!)
        .eq("patient_id", patientId)
        .order("collected_at", { ascending: false });
      return (data ?? []) as { id: string; sample_code: string; collected_at: string }[];
    },
  });
  const { data: dets = [], isLoading: detsLoading } = useQuery({
    queryKey: ["bg-dets", labId, patientId],
    enabled,
    queryFn: async (): Promise<Determination[]> => {
      const { data } = await supabase
        .from("lab_blood_group_determinations")
        .select("*")
        .eq("clinic_id", labId!)
        .eq("patient_id", patientId)
        .order("performed_at", { ascending: false });
      return (data ?? []) as Determination[];
    },
  });
  const { data: cards = [] } = useQuery({
    queryKey: ["bg-cards", labId, patientId],
    enabled,
    queryFn: async (): Promise<Card[]> => {
      const { data } = await supabase
        .from("lab_blood_group_cards")
        .select("*")
        .eq("clinic_id", labId!)
        .eq("patient_id", patientId)
        .order("issued_at", { ascending: false });
      return (data ?? []) as Card[];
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

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["bg-dets", labId, patientId] });
    qc.invalidateQueries({ queryKey: ["bg-cards", labId, patientId] });
  };
  const fail = (message?: string) =>
    toast.error(t(/lab_err_\w+/.exec(message ?? "")?.[0] ?? "error"));

  const saveDetermination = async () => {
    if (!form || !current || !patientId) return;
    if (!form.sample_id || !form.abo || !form.rhd) {
      toast.error(t("bg_required"));
      return;
    }
    if (form.technique !== "automated" && !form.second_reader_name.trim()) {
      toast.error(t("bg_second_reader_required"));
      return;
    }
    const sign = (v: string) => (v === "pos" || v === "neg" ? v : null);
    setSaving(true);
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from("lab_blood_group_determinations").insert({
      clinic_id: current.id,
      patient_id: patientId,
      sample_id: form.sample_id,
      abo: form.abo,
      rhd: form.rhd,
      rh_c_upper: sign(form.rh_c_upper),
      rh_c: sign(form.rh_c),
      rh_e_upper: sign(form.rh_e_upper),
      rh_e: sign(form.rh_e),
      kel1: sign(form.kel1),
      antibody_screen: sign(form.antibody_screen),
      antibody_identity:
        form.antibody_screen === "pos" ? form.antibody_identity.trim() || null : null,
      technique: form.technique,
      reagent_lot: form.reagent_lot.trim() || null,
      second_reader_name: form.second_reader_name.trim() || null,
      notes: form.notes.trim() || null,
      performed_by: auth.user?.id,
    });
    setSaving(false);
    if (error) return fail(error.message);
    toast.success(t("bg_saved"));
    setForm(null);
    refresh();
  };

  const validate = async (id: string) => {
    const { error } = await supabase.rpc("validate_blood_group_determination", { _id: id });
    if (error) return fail(error.message);
    toast.success(t("bg_validated"));
    refresh();
  };

  const issue = async () => {
    if (!current || !patientId) return;
    const { error } = await supabase.rpc("issue_blood_group_card", {
      _patient_id: patientId,
      _clinic_id: current.id,
    });
    if (error) return fail(error.message);
    toast.success(t("bg_card_issued"));
    refresh();
  };

  const confirmReason = async () => {
    if (!reasonFor) return;
    if (reason.trim().length < 3) {
      toast.error(t("lab_reason_min"));
      return;
    }
    const { error } =
      reasonFor.kind === "det"
        ? await supabase.rpc("cancel_blood_group_determination", {
            _id: reasonFor.id,
            _reason: reason.trim(),
          })
        : await supabase.rpc("revoke_blood_group_card", {
            _card_id: reasonFor.id,
            _reason: reason.trim(),
          });
    if (error) return fail(error.message);
    setReasonFor(null);
    setReason("");
    refresh();
  };

  const biologistName = async (id: string) => {
    const { data } = await supabase
      .from("public_profiles")
      .select("full_name")
      .eq("id", id)
      .maybeSingle();
    return data?.full_name ?? "";
  };

  const printCard = async (c: Card) => {
    try {
      const printer = pickPrinter(printers, "card");
      const html = bloodCardHtml(c, {
        labels,
        lang,
        labName: current?.name ?? "",
        biologist: await biologistName(c.issued_by),
        qrDataUrl: await qrDataUrl(c.card_number, 240),
        date: (d) => formatDate(d, lang),
      });
      const res = await printHtml(printer, "blood_card", html);
      if (res.queued && printer)
        toast.success(t("lis_print_sent").replace("{printer}", printer.name));
    } catch (e) {
      fail(e instanceof Error ? e.message : undefined);
    }
  };

  const printA4 = async (c: Card) => {
    try {
      const printer = pickPrinter(printers, "document");
      const used = dets.filter((d) => c.determination_ids.includes(d.id));
      const html = bloodGroupA4Html(
        c,
        used.map((d) => ({
          performed_at: d.performed_at,
          sample_code: samples.find((s) => s.id === d.sample_id)?.sample_code ?? "",
          technique: d.technique,
          abo: d.abo,
          rhd: d.rhd,
        })),
        {
          labels,
          techniqueLabel: (x) => t(`bg_tech_${x}`),
          lang,
          biologist: await biologistName(c.issued_by),
          date: (d) => formatDate(d, lang),
          letterhead: await fetchLabLetterhead(c.clinic_id),
        },
      );
      const res = await printHtml(printer, "document", html);
      if (res.queued && printer)
        toast.success(t("lis_print_sent").replace("{printer}", printer.name));
    } catch (e) {
      fail(e instanceof Error ? e.message : undefined);
    }
  };

  const signSelect = (key: keyof Form, label: string) => (
    <div className="space-y-1">
      <Label htmlFor={`bg-${key}`}>{label}</Label>
      <Select
        value={form?.[key] || "nt"}
        onValueChange={(v) => setForm((f) => (f ? { ...f, [key]: v === "nt" ? "" : v } : f))}
      >
        <SelectTrigger id={`bg-${key}`} className="w-24">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="nt">{t("bg_not_tested")}</SelectItem>
          <SelectItem value="pos">+</SelectItem>
          <SelectItem value="neg">−</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Droplet className="size-6 text-primary" /> {t("nav_lab_blood_groups")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("bg_page_desc")}</p>
      </div>

      <LabPicker labs={labs} current={current} onChange={setCurrent} />

      {labsLoading ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !current ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("lis_no_lab")}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[18rem_1fr] sm:items-end">
            <div className="space-y-1">
              <Label htmlFor="bg-search">{t("bg_find_patient")}</Label>
              <Input id="bg-search" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bg-patient">{t("bg_patient")}</Label>
              <Select value={patientId} onValueChange={setPatientId}>
                <SelectTrigger id="bg-patient">
                  <SelectValue placeholder={t("lab_select_patient_placeholder")} />
                </SelectTrigger>
                <SelectContent>
                  {shown.slice(0, 100).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.full_name}
                      {p.date_of_birth ? ` — ${formatDate(p.date_of_birth, lang)}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {patient && (
            <>
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
                  <CardTitle className="text-base">{t("bg_determinations")}</CardTitle>
                  <Button
                    onClick={() => setForm({ ...EMPTY, sample_id: samples[0]?.id ?? "" })}
                    disabled={!samples.length}
                  >
                    <Plus className="size-4" /> {t("bg_new")}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!samples.length && (
                    <p className="text-sm text-muted-foreground">{t("bg_no_sample")}</p>
                  )}
                  {detsLoading ? (
                    <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
                  ) : dets.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted-foreground">{t("bg_none")}</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{t("bg_date")}</TableHead>
                            <TableHead>{t("sample_code")}</TableHead>
                            <TableHead>{t("bg_group")}</TableHead>
                            <TableHead>{t("bg_phenotype")}</TableHead>
                            <TableHead>{t("bg_rai")}</TableHead>
                            <TableHead>{t("bg_technique")}</TableHead>
                            <TableHead>{t("dash_status")}</TableHead>
                            <TableHead className="text-end">{t("common_actions")}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {dets.map((d) => (
                            <TableRow
                              key={d.id}
                              className={d.status === "cancelled" ? "opacity-50" : ""}
                            >
                              <TableCell className="text-xs">
                                {formatDate(d.performed_at, lang)}
                              </TableCell>
                              <TableCell className="font-mono text-xs" dir="ltr">
                                {samples.find((s) => s.id === d.sample_id)?.sample_code ?? "—"}
                              </TableCell>
                              <TableCell className="font-bold" dir="ltr">
                                {groupShort(d, t("bg_rhd_weak"))}
                              </TableCell>
                              <TableCell className="text-xs" dir="ltr">
                                {phenotypeText(d) || "—"}
                              </TableCell>
                              <TableCell className="text-xs">
                                {d.antibody_screen
                                  ? `${t(`bg_rai_${d.antibody_screen}`)}${d.antibody_identity ? ` : ${d.antibody_identity}` : ""}`
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-xs">
                                {t(`bg_tech_${d.technique}`)}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    d.status === "validated"
                                      ? "default"
                                      : d.status === "cancelled"
                                        ? "outline"
                                        : "secondary"
                                  }
                                >
                                  {t(`bg_st_${d.status}`)}
                                </Badge>
                              </TableCell>
                              <TableCell className="space-x-1 text-end">
                                {isBiologist && d.status === "draft" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => validate(d.id)}
                                  >
                                    <BadgeCheck className="size-4" /> {t("bg_validate")}
                                  </Button>
                                )}
                                {isBiologist && d.status !== "cancelled" && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setReasonFor({ kind: "det", id: d.id })}
                                    aria-label={t("bg_cancel")}
                                    title={t("bg_cancel")}
                                  >
                                    <XCircle className="size-4" />
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">{t("bg_rule_note")}</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
                  <CardTitle className="text-base">{t("bg_cards")}</CardTitle>
                  {isBiologist && (
                    <Button onClick={issue} disabled={!dets.some((d) => d.status === "validated")}>
                      <CreditCard className="size-4" /> {t("bg_issue")}
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  {cards.length === 0 ? (
                    <p className="py-4 text-center text-sm text-muted-foreground">
                      {t("bg_no_card")}
                    </p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {cards.map((c) => (
                        <li
                          key={c.id}
                          className="flex flex-wrap items-center justify-between gap-3 p-3"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="rounded-md border-2 border-foreground px-2 py-1 text-lg font-extrabold"
                              dir="ltr"
                            >
                              {groupShort(c, t("bg_rhd_weak"))}
                            </span>
                            <div className="text-sm">
                              <p className="font-mono" dir="ltr">
                                {c.card_number}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {formatDate(c.issued_at, lang)} ·{" "}
                                {c.revoked_at
                                  ? t("bg_revoked")
                                  : t(
                                      c.status === "definitive"
                                        ? "bg_definitive"
                                        : "bg_provisional",
                                    )}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => printCard(c)}
                              disabled={!!c.revoked_at}
                            >
                              <CreditCard className="size-4" /> {t("bg_print_card")}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => printA4(c)}>
                              <FileText className="size-4" /> {t("bg_print_a4")}
                            </Button>
                            {isBiologist && !c.revoked_at && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setReasonFor({ kind: "card", id: c.id })}
                              >
                                <ShieldX className="size-4" /> {t("bg_revoke")}
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("bg_new")}</DialogTitle>
            <DialogDescription>{patient?.full_name}</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="bg-sample">{t("sample_code")}</Label>
                <Select
                  value={form.sample_id}
                  onValueChange={(v) => setForm({ ...form, sample_id: v })}
                >
                  <SelectTrigger id="bg-sample">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {samples.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.sample_code} — {formatDate(s.collected_at, lang)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="bg-abo">{t("bg_abo")}</Label>
                  <Select value={form.abo} onValueChange={(v) => setForm({ ...form, abo: v })}>
                    <SelectTrigger id="bg-abo">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {["A", "B", "AB", "O"].map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bg-rhd">{t("bg_rhd")}</Label>
                  <Select value={form.rhd} onValueChange={(v) => setForm({ ...form, rhd: v })}>
                    <SelectTrigger id="bg-rhd">
                      <SelectValue placeholder="—" />
                    </SelectTrigger>
                    <SelectContent>
                      {(["pos", "neg", "weak"] as const).map((r) => (
                        <SelectItem key={r} value={r}>
                          {t(`bg_rhd_${r}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t("bg_phenotype")}</legend>
                <div className="flex flex-wrap gap-3">
                  {ANTIGENS.map(([key, name]) => (
                    <div key={key}>{signSelect(key, name)}</div>
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="bg-rai">{t("bg_rai")}</Label>
                  <Select
                    value={form.antibody_screen || "nt"}
                    onValueChange={(v) =>
                      setForm({ ...form, antibody_screen: v === "nt" ? "" : v })
                    }
                  >
                    <SelectTrigger id="bg-rai">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="nt">{t("bg_rai_none")}</SelectItem>
                      <SelectItem value="neg">{t("bg_rai_neg")}</SelectItem>
                      <SelectItem value="pos">{t("bg_rai_pos")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.antibody_screen === "pos" && (
                  <div className="space-y-1">
                    <Label htmlFor="bg-ai">{t("bg_antibody_identity")}</Label>
                    <Input
                      id="bg-ai"
                      value={form.antibody_identity}
                      onChange={(e) => setForm({ ...form, antibody_identity: e.target.value })}
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <Label htmlFor="bg-tech">{t("bg_technique")}</Label>
                  <Select
                    value={form.technique}
                    onValueChange={(v) => setForm({ ...form, technique: v })}
                  >
                    <SelectTrigger id="bg-tech">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {["automated", "manual_card", "manual_tube"].map((x) => (
                        <SelectItem key={x} value={x}>
                          {t(`bg_tech_${x}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="bg-lot">{t("bg_reagent_lot")}</Label>
                  <Input
                    id="bg-lot"
                    dir="ltr"
                    value={form.reagent_lot}
                    onChange={(e) => setForm({ ...form, reagent_lot: e.target.value })}
                  />
                </div>
                {form.technique !== "automated" && (
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="bg-reader">{t("bg_second_reader")}</Label>
                    <Input
                      id="bg-reader"
                      value={form.second_reader_name}
                      onChange={(e) => setForm({ ...form, second_reader_name: e.target.value })}
                    />
                  </div>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="bg-notes">{t("notes")}</Label>
                <Textarea
                  id="bg-notes"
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
            <Button onClick={saveDetermination} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!reasonFor} onOpenChange={(o) => !o && setReasonFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reasonFor?.kind === "card" ? t("bg_revoke") : t("bg_cancel")}
            </DialogTitle>
            <DialogDescription>{t("bg_reason_desc")}</DialogDescription>
          </DialogHeader>
          <Label htmlFor="bg-reason">{t("dash_reason")}</Label>
          <Textarea id="bg-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonFor(null)}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" onClick={confirmReason}>
              {t("common_confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
