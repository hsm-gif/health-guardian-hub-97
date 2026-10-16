import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Cpu, KeyRound, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
import { listAnalyzers, rotateAnalyzerKey, upsertAnalyzer } from "@/lib/lab-analyzers.functions";
import { testName } from "@/lib/lab/names";
import type { LabTest } from "@/lib/lab/types";

export const Route = createFileRoute("/_authenticated/lab/analyzers")({
  component: LabAnalyzersPage,
});

type Analyzer = {
  id: string;
  clinic_id: string;
  name: string;
  model: string | null;
  protocol: string;
  allowed_ip: string | null;
  active: boolean;
  last_seen_at: string | null;
};

type Form = {
  id?: string;
  name: string;
  model: string;
  protocol: "astm" | "hl7";
  allowed_ip: string;
  active: boolean;
};

/** Configuration of the lab connector for one analyzer (lab-connector/README.md). */
function connectorConfig(a: { name: string; protocol: string }, key: string): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return JSON.stringify(
    {
      server: origin,
      analyzers: [
        {
          name: a.name,
          protocol: a.protocol,
          key,
          transport: { type: "tcp-server", port: a.protocol === "hl7" ? 2575 : 5001 },
        },
      ],
    },
    null,
    2,
  );
}

function LabAnalyzersPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const listFn = useServerFn(listAnalyzers);
  const upsertFn = useServerFn(upsertAnalyzer);
  const rotateFn = useServerFn(rotateAnalyzerKey);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [newKey, setNewKey] = useState<{
    analyzer: { name: string; protocol: string };
    key: string;
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [rotateFor, setRotateFor] = useState<Analyzer | null>(null);

  const { data: analyzers = [], isLoading } = useQuery({
    queryKey: ["lab-analyzers"],
    queryFn: async () => (await listFn()).analyzers as Analyzer[],
  });
  const mine = analyzers.filter((a) => a.clinic_id === current?.id);
  const active = mine.find((a) => a.id === selected) ?? mine[0] ?? null;

  const save = async () => {
    if (!form || !current) return;
    if (!form.name.trim()) {
      toast.error(t("lis_analyzer_name_required"));
      return;
    }
    setSaving(true);
    try {
      const res = await upsertFn({
        data: {
          id: form.id,
          clinic_id: current.id,
          name: form.name.trim(),
          model: form.model.trim() || null,
          protocol: form.protocol,
          allowed_ip: form.allowed_ip.trim() || null,
          active: form.active,
        },
      });
      if (res.apiKey)
        setNewKey({
          analyzer: { name: form.name.trim(), protocol: form.protocol },
          key: res.apiKey,
        });
      toast.success(t("lis_analyzer_saved"));
      setForm(null);
      qc.invalidateQueries({ queryKey: ["lab-analyzers"] });
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    } finally {
      setSaving(false);
    }
  };

  const rotate = async (a: Analyzer) => {
    try {
      const res = await rotateFn({ data: { id: a.id } });
      setNewKey({ analyzer: a, key: res.apiKey });
    } catch (e) {
      toast.error(e instanceof Error ? t(e.message) : t("error"));
    } finally {
      setRotateFor(null);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("lis_copied"));
    } catch {
      toast.error(t("error"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Cpu className="size-6 text-primary" /> {t("nav_lab_analyzers")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t("lis_analyzers_desc")}</p>
        </div>
        {current && (
          <Button
            onClick={() =>
              setForm({ name: "", model: "", protocol: "astm", allowed_ip: "", active: true })
            }
          >
            <Plus className="size-4" /> {t("lis_analyzer_new")}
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
      ) : mine.length === 0 ? (
        <Card>
          <CardContent className="space-y-2 py-8 text-center text-sm text-muted-foreground">
            <p>{t("lis_analyzers_empty")}</p>
            <p>{t("lis_analyzers_how")}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
          <ul className="space-y-2" aria-label={t("nav_lab_analyzers")}>
            {mine.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => setSelected(a.id)}
                  aria-current={active?.id === a.id}
                  className={`w-full rounded-lg border p-3 text-start transition-colors ${
                    active?.id === a.id ? "border-primary bg-primary/5" : "hover:bg-muted"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{a.name}</span>
                    <Badge variant={a.active ? "secondary" : "outline"}>
                      {a.active ? a.protocol.toUpperCase() : t("lis_inactive")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {a.last_seen_at
                      ? `${t("lis_last_seen")} ${formatRelative(a.last_seen_at, lang)}`
                      : t("lis_never_seen")}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {active && (
            <AnalyzerPanel
              key={active.id}
              analyzer={active}
              onEdit={() =>
                setForm({
                  id: active.id,
                  name: active.name,
                  model: active.model ?? "",
                  protocol: active.protocol as "astm" | "hl7",
                  allowed_ip: active.allowed_ip ?? "",
                  active: active.active,
                })
              }
              onRotate={() => setRotateFor(active)}
            />
          )}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? t("lis_analyzer_edit") : t("lis_analyzer_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="an-name">{t("lis_analyzer_name")}</Label>
                <Input
                  id="an-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="an-model">{t("lis_analyzer_model")}</Label>
                <Input
                  id="an-model"
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="an-proto">{t("lis_protocol")}</Label>
                <Select
                  value={form.protocol}
                  onValueChange={(v) => setForm({ ...form, protocol: v as "astm" | "hl7" })}
                >
                  <SelectTrigger id="an-proto">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="astm">{t("lis_protocol_astm")}</SelectItem>
                    <SelectItem value="hl7">{t("lis_protocol_hl7")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="an-ip">{t("lis_allowed_ip")}</Label>
                <Input
                  id="an-ip"
                  dir="ltr"
                  placeholder="203.0.113.10"
                  value={form.allowed_ip}
                  onChange={(e) => setForm({ ...form, allowed_ip: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">{t("lis_allowed_ip_hint")}</p>
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  id="an-active"
                  checked={form.active}
                  onCheckedChange={(v) => setForm({ ...form, active: v })}
                />
                <Label htmlFor="an-active">{t("lis_active")}</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />} {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rotateFor} onOpenChange={(o) => !o && setRotateFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("lis_rotate_key")}</DialogTitle>
            <DialogDescription>{t("lis_rotate_confirm")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRotateFor(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={() => rotateFor && rotate(rotateFor)}>{t("common_confirm")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!newKey} onOpenChange={(o) => !o && setNewKey(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("lis_key_title")}</DialogTitle>
            <DialogDescription>{t("lis_key_once")}</DialogDescription>
          </DialogHeader>
          {newKey && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate rounded bg-muted px-2 py-1 text-sm" dir="ltr">
                  {newKey.key}
                </code>
                <Button size="sm" variant="outline" onClick={() => copy(newKey.key)}>
                  <Copy className="size-4" /> {t("lis_copy")}
                </Button>
              </div>
              <p className="text-sm">{t("lis_connector_config")}</p>
              <pre className="max-h-64 overflow-auto rounded bg-muted p-3 text-xs" dir="ltr">
                {connectorConfig(newKey.analyzer, newKey.key)}
              </pre>
              <Button
                size="sm"
                variant="outline"
                onClick={() => copy(connectorConfig(newKey.analyzer, newKey.key))}
              >
                <Copy className="size-4" /> {t("lis_copy_config")}
              </Button>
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

type Mapping = {
  id: string;
  test_id: string;
  analyzer_code: string;
  factor: number;
  send_orders: boolean;
};

type Message = {
  id: string;
  direction: string;
  kind: string;
  status: string;
  error: string | null;
  raw_payload: string;
  created_at: string;
};

function AnalyzerPanel({
  analyzer,
  onEdit,
  onRotate,
}: {
  analyzer: Analyzer;
  onEdit: () => void;
  onRotate: () => void;
}) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const [draft, setDraft] = useState({
    test_id: "",
    analyzer_code: "",
    factor: "1",
    send_orders: true,
  });
  const [openMsg, setOpenMsg] = useState<string | null>(null);

  const { data: tests = [] } = useQuery({
    queryKey: ["lab-tests", analyzer.clinic_id],
    queryFn: async (): Promise<LabTest[]> => {
      const { data } = await supabase
        .from("lab_tests")
        .select("*")
        .eq("clinic_id", analyzer.clinic_id)
        .order("code");
      return (data ?? []) as LabTest[];
    },
  });
  const { data: maps = [] } = useQuery({
    queryKey: ["lab-analyzer-tests", analyzer.id],
    queryFn: async (): Promise<Mapping[]> => {
      const { data } = await supabase
        .from("lab_analyzer_tests")
        .select("id,test_id,analyzer_code,factor,send_orders")
        .eq("analyzer_id", analyzer.id)
        .order("analyzer_code");
      return (data ?? []) as Mapping[];
    },
  });
  const { data: messages = [], isFetching } = useQuery({
    queryKey: ["lab-analyzer-messages", analyzer.id],
    refetchInterval: 15_000,
    queryFn: async (): Promise<Message[]> => {
      const { data } = await supabase
        .from("lab_analyzer_messages")
        .select("id,direction,kind,status,error,raw_payload,created_at")
        .eq("analyzer_id", analyzer.id)
        .order("created_at", { ascending: false })
        .limit(50);
      return (data ?? []) as Message[];
    },
  });

  const refreshMaps = () => qc.invalidateQueries({ queryKey: ["lab-analyzer-tests", analyzer.id] });

  const addMap = async () => {
    const factor = Number(draft.factor.replace(",", "."));
    if (!draft.test_id || !draft.analyzer_code.trim() || !(factor > 0)) {
      toast.error(t("lis_map_required"));
      return;
    }
    const { error } = await supabase.from("lab_analyzer_tests").insert({
      analyzer_id: analyzer.id,
      test_id: draft.test_id,
      analyzer_code: draft.analyzer_code.trim(),
      factor,
      send_orders: draft.send_orders,
    });
    if (error) {
      toast.error(error.code === "23505" ? t("lis_map_duplicate") : t("lab_err_not_allowed"));
      return;
    }
    setDraft({ test_id: "", analyzer_code: "", factor: "1", send_orders: true });
    refreshMaps();
  };

  const removeMap = async (id: string) => {
    const { error } = await supabase.from("lab_analyzer_tests").delete().eq("id", id);
    if (error) toast.error(t("lab_err_not_allowed"));
    refreshMaps();
  };

  const endpoint =
    typeof window === "undefined"
      ? ""
      : `${window.location.origin}/api/public/lab/${analyzer.protocol}/message`;
  const unmapped = tests.filter((x) => x.active && !maps.some((m) => m.test_id === x.id));

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle>{analyzer.name}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {[analyzer.model, t(`lis_protocol_${analyzer.protocol}`)].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground" dir="ltr">
            {endpoint}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onEdit}>
            <Pencil className="size-4" /> {t("edit")}
          </Button>
          <Button size="sm" variant="outline" onClick={onRotate}>
            <KeyRound className="size-4" /> {t("lis_rotate_key")}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="codes">
          <TabsList>
            <TabsTrigger value="codes">{t("lis_codes_tab")}</TabsTrigger>
            <TabsTrigger value="log">{t("lis_log_tab")}</TabsTrigger>
          </TabsList>
          <TabsContent value="codes" className="space-y-4">
            <p className="text-sm text-muted-foreground">{t("lis_codes_desc")}</p>
            {tests.length === 0 ? (
              <p className="text-sm">
                {t("lis_tests_empty")}{" "}
                <Link to="/lab/tests" className="underline">
                  {t("nav_lab_tests")}
                </Link>
              </p>
            ) : (
              <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_9rem_6rem_auto_auto] sm:items-end">
                <div className="space-y-1">
                  <Label htmlFor="map-test">{t("lis_test_name")}</Label>
                  <Select
                    value={draft.test_id}
                    onValueChange={(v) => setDraft({ ...draft, test_id: v })}
                  >
                    <SelectTrigger id="map-test">
                      <SelectValue placeholder={t("lis_choose_test")} />
                    </SelectTrigger>
                    <SelectContent>
                      {unmapped.map((x) => (
                        <SelectItem key={x.id} value={x.id}>
                          {x.code} — {testName(x, lang)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="map-code">{t("lis_analyzer_code")}</Label>
                  <Input
                    id="map-code"
                    dir="ltr"
                    value={draft.analyzer_code}
                    onChange={(e) => setDraft({ ...draft, analyzer_code: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="map-factor">{t("lis_factor")}</Label>
                  <Input
                    id="map-factor"
                    dir="ltr"
                    inputMode="decimal"
                    value={draft.factor}
                    onChange={(e) => setDraft({ ...draft, factor: e.target.value })}
                  />
                </div>
                <div className="flex items-center gap-2 pb-2">
                  <Switch
                    id="map-send"
                    checked={draft.send_orders}
                    onCheckedChange={(v) => setDraft({ ...draft, send_orders: v })}
                  />
                  <Label htmlFor="map-send">{t("lis_send_orders")}</Label>
                </div>
                <Button onClick={addMap}>
                  <Plus className="size-4" /> {t("lis_add")}
                </Button>
              </div>
            )}
            {maps.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("lis_analyzer_code")}</TableHead>
                    <TableHead>{t("lis_test_name")}</TableHead>
                    <TableHead>{t("lis_factor")}</TableHead>
                    <TableHead>{t("lis_send_orders")}</TableHead>
                    <TableHead className="text-end">{t("common_actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {maps.map((m) => {
                    const test = tests.find((x) => x.id === m.test_id);
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="font-mono text-xs" dir="ltr">
                          {m.analyzer_code}
                        </TableCell>
                        <TableCell>
                          {test ? `${test.code} — ${testName(test, lang)}` : "—"}
                        </TableCell>
                        <TableCell dir="ltr">{m.factor}</TableCell>
                        <TableCell>{m.send_orders ? t("lis_yes") : t("lis_no")}</TableCell>
                        <TableCell className="text-end">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => removeMap(m.id)}
                            aria-label={t("delete")}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </TabsContent>
          <TabsContent value="log" className="space-y-2">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              {t("lis_log_desc")} {isFetching && <Loader2 className="size-3 animate-spin" />}
            </p>
            {messages.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("lis_log_empty")}</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {messages.map((m) => (
                  <li key={m.id} className="p-3 text-sm">
                    <button
                      type="button"
                      className="flex w-full flex-wrap items-center justify-between gap-2 text-start"
                      onClick={() => setOpenMsg(openMsg === m.id ? null : m.id)}
                      aria-expanded={openMsg === m.id}
                    >
                      <span className="flex items-center gap-2">
                        <Badge variant="outline">{t(`lis_dir_${m.direction}`)}</Badge>
                        {t(`lis_kind_${m.kind}`)}
                      </span>
                      <span className="flex items-center gap-2">
                        <Badge
                          variant={
                            m.status === "error"
                              ? "destructive"
                              : m.status === "partial"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {t(`lis_msg_${m.status}`)}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(m.created_at, lang)}
                        </span>
                      </span>
                    </button>
                    {m.error && (
                      <p className="mt-1 text-xs text-destructive" dir="ltr">
                        {m.error}
                      </p>
                    )}
                    {openMsg === m.id && (
                      <pre
                        className="mt-2 max-h-64 overflow-auto rounded bg-muted p-2 text-xs"
                        dir="ltr"
                      >
                        {m.raw_payload.replace(/\r/g, "\n")}
                      </pre>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
