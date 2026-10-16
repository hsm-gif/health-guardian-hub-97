import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, KeyRound, Loader2, Pencil, Plus, Printer, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LabPicker } from "@/components/lab/LabPicker";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { formatDateTime, formatRelative } from "@/lib/format";
import { createPrintAgent, rotatePrintAgentKey } from "@/lib/lab-printing.functions";
import { printTest, type LabPrinter } from "@/lib/lab/print-jobs";

export const Route = createFileRoute("/_authenticated/lab/printers")({
  component: LabPrintersPage,
});

type Agent = {
  id: string;
  name: string;
  allowed_ip: string | null;
  active: boolean;
  last_seen_at: string | null;
};
type Job = {
  id: string;
  printer_id: string;
  kind: string;
  status: string;
  error: string | null;
  copies: number;
  created_at: string;
};

const KINDS = ["label", "ticket", "card", "document"] as const;
const LANGUAGES = {
  label: ["zpl", "html"],
  ticket: ["escpos", "html"],
  card: ["html"],
  document: ["html"],
} as const;

type PrinterForm = Omit<
  LabPrinter,
  "id" | "clinic_id" | "port" | "label_width_mm" | "label_height_mm" | "dpi"
> & {
  id?: string;
  port: string;
  label_width_mm: string;
  label_height_mm: string;
  dpi: string;
};

const EMPTY: PrinterForm = {
  name: "",
  kind: "label",
  language: "zpl",
  connection: "network",
  host: "",
  port: "9100",
  device: "",
  system_name: "",
  agent_id: null,
  label_width_mm: "50",
  label_height_mm: "25",
  dpi: "203",
  is_default: true,
  active: true,
};

function LabPrintersPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const createAgentFn = useServerFn(createPrintAgent);
  const rotateFn = useServerFn(rotatePrintAgentKey);
  const [form, setForm] = useState<PrinterForm | null>(null);
  const [agentForm, setAgentForm] = useState<{ name: string; allowed_ip: string } | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const labId = current?.id;
  const { data: printers = [] } = useQuery({
    queryKey: ["lab-printers", labId],
    enabled: !!labId,
    queryFn: async (): Promise<LabPrinter[]> => {
      const { data } = await supabase
        .from("lab_printers")
        .select("*")
        .eq("clinic_id", labId!)
        .order("name");
      return (data ?? []) as LabPrinter[];
    },
  });
  const { data: agents = [] } = useQuery({
    queryKey: ["lab-print-agents", labId],
    enabled: !!labId,
    queryFn: async (): Promise<Agent[]> => {
      const { data } = await supabase
        .from("lab_print_agents")
        .select("id,name,allowed_ip,active,last_seen_at")
        .eq("clinic_id", labId!)
        .order("name");
      return (data ?? []) as Agent[];
    },
  });
  const { data: jobs = [], isFetching } = useQuery({
    queryKey: ["lab-print-jobs", labId],
    enabled: !!labId,
    refetchInterval: 5_000,
    queryFn: async (): Promise<Job[]> => {
      const { data } = await supabase
        .from("lab_print_jobs")
        .select("id,printer_id,kind,status,error,copies,created_at")
        .eq("clinic_id", labId!)
        .order("created_at", { ascending: false })
        .limit(50);
      return (data ?? []) as Job[];
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["lab-printers", labId] });
    qc.invalidateQueries({ queryKey: ["lab-print-agents", labId] });
    qc.invalidateQueries({ queryKey: ["lab-print-jobs", labId] });
  };

  const savePrinter = async () => {
    if (!form || !current) return;
    const needsAgent = form.connection !== "browser";
    if (
      !form.name.trim() ||
      (form.connection === "network" && !/^[A-Za-z0-9.:-]{1,255}$/.test(form.host ?? "")) ||
      (form.connection === "device" && !form.device?.trim()) ||
      (form.connection === "system" && !form.system_name?.trim()) ||
      (needsAgent && !form.agent_id)
    ) {
      toast.error(t("lis_printer_required"));
      return;
    }
    const row = {
      clinic_id: current.id,
      name: form.name.trim(),
      kind: form.kind,
      language: form.language,
      connection: form.connection,
      host: form.connection === "network" ? form.host : null,
      port: Number(form.port) || 9100,
      device: form.connection === "device" ? form.device : null,
      system_name: form.connection === "system" ? form.system_name : null,
      agent_id: needsAgent ? form.agent_id : null,
      label_width_mm: Number(form.label_width_mm.replace(",", ".")) || 50,
      label_height_mm: Number(form.label_height_mm.replace(",", ".")) || 25,
      dpi: Number(form.dpi),
      is_default: form.is_default,
      active: form.active,
    };
    setSaving(true);
    // Only one default printer per kind: the previous one steps down.
    if (row.is_default) {
      await supabase
        .from("lab_printers")
        .update({ is_default: false })
        .eq("clinic_id", current.id)
        .eq("kind", row.kind)
        .neq("id", form.id ?? "00000000-0000-0000-0000-000000000000");
    }
    const { error } = form.id
      ? await supabase.from("lab_printers").update(row).eq("id", form.id)
      : await supabase.from("lab_printers").insert(row);
    setSaving(false);
    if (error) {
      toast.error(t("lis_printer_save_error"));
      return;
    }
    toast.success(t("lis_printer_saved"));
    setForm(null);
    refresh();
  };

  const saveAgent = async () => {
    if (!agentForm || !current || !agentForm.name.trim()) return;
    setSaving(true);
    try {
      const res = await createAgentFn({
        data: {
          clinic_id: current.id,
          name: agentForm.name.trim(),
          allowed_ip: agentForm.allowed_ip.trim() || null,
        },
      });
      setNewKey(res.key);
      setAgentForm(null);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    } finally {
      setSaving(false);
    }
  };

  const rotate = async (id: string) => {
    try {
      setNewKey((await rotateFn({ data: { id } })).key);
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    }
  };

  const test = async (p: LabPrinter) => {
    try {
      const res = await printTest(
        p,
        `MediLink · ${p.name}`,
        formatDateTime(new Date(), lang),
        lang,
      );
      if (res.queued) toast.success(t("lis_print_queued"));
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    }
  };

  const setJob = async (id: string, status: "cancelled" | "queued") => {
    const { error } = await supabase.rpc("set_lab_print_job_status", {
      _job_id: id,
      _status: status,
    });
    if (error) toast.error(t("lab_err_not_allowed"));
    refresh();
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("lis_copied"));
    } catch {
      toast.error(t("error"));
    }
  };

  const agentConfig = (key: string) =>
    JSON.stringify(
      {
        server: typeof window === "undefined" ? "" : window.location.origin,
        analyzers: [],
        printAgent: { key },
      },
      null,
      2,
    );

  const languages = form ? LANGUAGES[form.kind] : [];
  const connections = form?.language === "html" ? ["system", "browser"] : ["network", "device"];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Printer className="size-6 text-primary" /> {t("nav_lab_printers")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t("lis_printers_desc")}</p>
        </div>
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
        <Tabs defaultValue="printers">
          <TabsList>
            <TabsTrigger value="printers">{t("lis_printers_tab")}</TabsTrigger>
            <TabsTrigger value="agents">{t("lis_agents_tab")}</TabsTrigger>
            <TabsTrigger value="jobs">{t("lis_jobs_tab")}</TabsTrigger>
          </TabsList>

          <TabsContent value="printers" className="space-y-3">
            <div className="flex justify-end">
              <Button onClick={() => setForm({ ...EMPTY, agent_id: agents[0]?.id ?? null })}>
                <Plus className="size-4" /> {t("lis_printer_new")}
              </Button>
            </div>
            {printers.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  {t("lis_printers_empty")}
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {printers.map((p) => (
                  <Card key={p.id} className={p.active ? "" : "opacity-60"}>
                    <CardContent className="space-y-2 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">{p.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {t(`lis_pkind_${p.kind}`)} · {t(`lis_plang_${p.language}`)} ·{" "}
                            {t(`lis_pconn_${p.connection}`)}
                          </p>
                        </div>
                        {p.is_default && <Badge variant="secondary">{t("lis_default")}</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground" dir="ltr">
                        {p.connection === "network"
                          ? `${p.host}:${p.port}`
                          : p.connection === "device"
                            ? p.device
                            : p.connection === "system"
                              ? p.system_name
                              : ""}
                        {p.kind === "label" || p.kind === "ticket"
                          ? ` · ${p.label_width_mm}×${p.label_height_mm} mm · ${p.dpi} dpi`
                          : ""}
                      </p>
                      {p.agent_id && (
                        <p className="text-xs text-muted-foreground">
                          {t("lis_served_by")}{" "}
                          {agents.find((a) => a.id === p.agent_id)?.name ?? "—"}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="outline" onClick={() => test(p)}>
                          <Printer className="size-4" /> {t("lis_test_print")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setForm({
                              ...p,
                              host: p.host ?? "",
                              device: p.device ?? "",
                              system_name: p.system_name ?? "",
                              port: String(p.port),
                              label_width_mm: String(p.label_width_mm),
                              label_height_mm: String(p.label_height_mm),
                              dpi: String(p.dpi),
                            })
                          }
                        >
                          <Pencil className="size-4" /> {t("edit")}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="agents" className="space-y-3">
            <p className="text-sm text-muted-foreground">{t("lis_agents_desc")}</p>
            <div className="flex justify-end">
              <Button onClick={() => setAgentForm({ name: "", allowed_ip: "" })}>
                <Plus className="size-4" /> {t("lis_agent_new")}
              </Button>
            </div>
            {agents.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  {t("lis_agents_empty")}
                </CardContent>
              </Card>
            ) : (
              <ul className="divide-y rounded-lg border">
                {agents.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{a.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.last_seen_at
                          ? `${t("lis_last_seen")} ${formatRelative(a.last_seen_at, lang)}`
                          : t("lis_never_seen")}
                        {a.allowed_ip ? ` · ${a.allowed_ip}` : ""}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => rotate(a.id)}>
                      <KeyRound className="size-4" /> {t("lis_rotate_key")}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>

          <TabsContent value="jobs" className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {t("lis_jobs_desc")} {isFetching && <Loader2 className="size-3 animate-spin" />}
            </p>
            {jobs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t("lis_jobs_empty")}
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("lis_job_doc")}</TableHead>
                    <TableHead>{t("lis_printer")}</TableHead>
                    <TableHead>{t("dash_status")}</TableHead>
                    <TableHead>{t("lis_job_time")}</TableHead>
                    <TableHead className="text-end">{t("common_actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {jobs.map((j) => (
                    <TableRow key={j.id}>
                      <TableCell>
                        {t(`lis_job_${j.kind}`)}
                        {j.copies > 1 ? ` ×${j.copies}` : ""}
                      </TableCell>
                      <TableCell>
                        {printers.find((p) => p.id === j.printer_id)?.name ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            j.status === "failed"
                              ? "destructive"
                              : j.status === "done"
                                ? "outline"
                                : "secondary"
                          }
                        >
                          {t(`lis_jst_${j.status}`)}
                        </Badge>
                        {j.error && (
                          <p className="mt-1 text-xs text-destructive" dir="ltr">
                            {j.error}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {formatDateTime(j.created_at, lang)}
                      </TableCell>
                      <TableCell className="text-end">
                        {j.status === "queued" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setJob(j.id, "cancelled")}
                            aria-label={t("cancel")}
                          >
                            <X className="size-4" />
                          </Button>
                        )}
                        {j.status === "failed" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setJob(j.id, "queued")}
                            aria-label={t("lis_retry")}
                          >
                            <RotateCcw className="size-4" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("lis_printer_edit") : t("lis_printer_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="pr-name">{t("lis_printer_name")}</Label>
                <Input
                  id="pr-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="pr-kind">{t("lis_printer_kind")}</Label>
                <Select
                  value={form.kind}
                  onValueChange={(v) => {
                    const kind = v as PrinterForm["kind"];
                    const language = LANGUAGES[kind][0];
                    setForm({
                      ...form,
                      kind,
                      language,
                      connection: language === "html" ? "browser" : "network",
                      label_width_mm: kind === "ticket" ? "80" : form.label_width_mm,
                    });
                  }}
                >
                  <SelectTrigger id="pr-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {t(`lis_pkind_${k}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="pr-lang">{t("lis_printer_language")}</Label>
                <Select
                  value={form.language}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      language: v as PrinterForm["language"],
                      connection: v === "html" ? "browser" : "network",
                    })
                  }
                >
                  <SelectTrigger id="pr-lang">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {languages.map((l) => (
                      <SelectItem key={l} value={l}>
                        {t(`lis_plang_${l}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="pr-conn">{t("lis_printer_connection")}</Label>
                <Select
                  value={form.connection}
                  onValueChange={(v) =>
                    setForm({ ...form, connection: v as PrinterForm["connection"] })
                  }
                >
                  <SelectTrigger id="pr-conn">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {connections.map((c) => (
                      <SelectItem key={c} value={c}>
                        {t(`lis_pconn_${c}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {form.connection === "network" && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="pr-host">{t("lis_printer_host")}</Label>
                    <Input
                      id="pr-host"
                      dir="ltr"
                      placeholder="192.168.1.50"
                      value={form.host ?? ""}
                      onChange={(e) => setForm({ ...form, host: e.target.value.trim() })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="pr-port">{t("lis_printer_port")}</Label>
                    <Input
                      id="pr-port"
                      dir="ltr"
                      inputMode="numeric"
                      value={form.port}
                      onChange={(e) => setForm({ ...form, port: e.target.value })}
                    />
                  </div>
                </>
              )}
              {form.connection === "device" && (
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="pr-device">{t("lis_printer_device")}</Label>
                  <Input
                    id="pr-device"
                    dir="ltr"
                    value={form.device ?? ""}
                    onChange={(e) => setForm({ ...form, device: e.target.value })}
                  />
                </div>
              )}
              {form.connection === "system" && (
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="pr-system">{t("lis_printer_system")}</Label>
                  <Input
                    id="pr-system"
                    dir="ltr"
                    value={form.system_name ?? ""}
                    onChange={(e) => setForm({ ...form, system_name: e.target.value })}
                  />
                </div>
              )}
              {form.connection !== "browser" && (
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="pr-agent">{t("lis_printer_agent")}</Label>
                  <Select
                    value={form.agent_id ?? ""}
                    onValueChange={(v) => setForm({ ...form, agent_id: v })}
                  >
                    <SelectTrigger id="pr-agent">
                      <SelectValue placeholder={t("lis_choose_agent")} />
                    </SelectTrigger>
                    <SelectContent>
                      {agents.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {agents.length === 0 && (
                    <p className="text-xs text-muted-foreground">{t("lis_agents_first")}</p>
                  )}
                </div>
              )}
              {(form.kind === "label" || form.kind === "ticket") && (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="pr-w">
                      {t(form.kind === "ticket" ? "lis_paper_width" : "lis_label_width")}
                    </Label>
                    <Input
                      id="pr-w"
                      dir="ltr"
                      inputMode="decimal"
                      value={form.label_width_mm}
                      onChange={(e) => setForm({ ...form, label_width_mm: e.target.value })}
                    />
                  </div>
                  {form.kind === "label" && (
                    <div className="space-y-1">
                      <Label htmlFor="pr-h">{t("lis_label_height")}</Label>
                      <Input
                        id="pr-h"
                        dir="ltr"
                        inputMode="decimal"
                        value={form.label_height_mm}
                        onChange={(e) => setForm({ ...form, label_height_mm: e.target.value })}
                      />
                    </div>
                  )}
                  {form.language === "zpl" && (
                    <div className="space-y-1">
                      <Label htmlFor="pr-dpi">{t("lis_dpi")}</Label>
                      <Select value={form.dpi} onValueChange={(v) => setForm({ ...form, dpi: v })}>
                        <SelectTrigger id="pr-dpi">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {["203", "300", "600"].map((d) => (
                            <SelectItem key={d} value={d}>
                              {d}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </>
              )}
              <div className="flex items-center gap-3">
                <Switch
                  id="pr-default"
                  checked={form.is_default}
                  onCheckedChange={(v) => setForm({ ...form, is_default: v })}
                />
                <Label htmlFor="pr-default">{t("lis_default_for_kind")}</Label>
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  id="pr-active"
                  checked={form.active}
                  onCheckedChange={(v) => setForm({ ...form, active: v })}
                />
                <Label htmlFor="pr-active">{t("lis_active")}</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={savePrinter} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!agentForm} onOpenChange={(o) => !o && setAgentForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("lis_agent_new")}</DialogTitle>
            <DialogDescription>{t("lis_agent_new_desc")}</DialogDescription>
          </DialogHeader>
          {agentForm && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="ag-name">{t("lis_agent_name")}</Label>
                <Input
                  id="ag-name"
                  value={agentForm.name}
                  onChange={(e) => setAgentForm({ ...agentForm, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ag-ip">{t("lis_allowed_ip")}</Label>
                <Input
                  id="ag-ip"
                  dir="ltr"
                  value={agentForm.allowed_ip}
                  onChange={(e) => setAgentForm({ ...agentForm, allowed_ip: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAgentForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={saveAgent} disabled={saving}>
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!newKey} onOpenChange={(o) => !o && setNewKey(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("lis_agent_key_title")}</DialogTitle>
            <DialogDescription>{t("lis_agent_key_once")}</DialogDescription>
          </DialogHeader>
          {newKey && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-muted px-2 py-1 text-sm" dir="ltr">
                  {newKey}
                </code>
                <Button size="sm" variant="outline" onClick={() => copy(newKey)}>
                  <Copy className="size-4" /> {t("lis_copy")}
                </Button>
              </div>
              <pre className="max-h-64 overflow-auto rounded bg-muted p-3 text-xs" dir="ltr">
                {agentConfig(newKey)}
              </pre>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setNewKey(null)}>{t("common_close")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
