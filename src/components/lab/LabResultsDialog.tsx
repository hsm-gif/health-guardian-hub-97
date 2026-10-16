import { Fragment, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Loader2,
  PhoneCall,
  Plus,
  ClipboardList,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { LAB_SECTIONS } from "@/lib/lab/catalog-defaults";
import { catalogOrder } from "@/lib/lab/catalog-import";
import { useServerFn } from "@tanstack/react-start";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { enterResults, listResultsBySample, technicalValidate } from "@/lib/lab-results.functions";
import { signSampleResults, revokeSignature, getSignature } from "@/lib/lab-signature.functions";
import { useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { statusLabel } from "@/lib/status-labels";
import { testName } from "@/lib/lab/names";

type Result = {
  id: string;
  test_id: string | null;
  analyte: string;
  value: string;
  unit: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  flag: string | null;
  analyzer_flag: string | null;
  status: string;
  comment: string | null;
  critical: boolean;
  delta_failed: boolean;
  delta_change_percent: number | null;
  hold_reasons: string[];
  autoverified: boolean;
  technical_validated_at: string | null;
  entered_by: string | null;
  referral_id: string | null;
};

type Alert = {
  id: string;
  analyte: string;
  value: string;
  unit: string | null;
  flag: string;
  doctor_notified_at: string | null;
  called_at: string | null;
  called_to: string | null;
};

type CatalogTest = {
  id: string;
  code: string;
  name_fr: string;
  name_ar: string | null;
  name_en: string | null;
  unit: string | null;
  section: string;
  position: number;
  result_type: "numeric" | "choice" | "text";
  choices: string[];
};

type Signature = {
  id: string;
  biologist_id: string;
  signed_at: string;
  signature_hash: string;
  revoked_at: string | null;
  revoke_reason: string | null;
} | null;

export function LabResultsDialog({
  sampleId,
  sampleCode,
  open,
  onClose,
}: {
  sampleId: string;
  sampleCode: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const listFn = useServerFn(listResultsBySample);
  const enterFn = useServerFn(enterResults);
  const validateFn = useServerFn(technicalValidate);
  const sigFn = useServerFn(getSignature);
  const signFn = useServerFn(signSampleResults);
  const revokeFn = useServerFn(revokeSignature);

  const [loading, setLoading] = useState(true);
  const [results, setResults] = useState<Result[]>([]);
  const [history, setHistory] = useState<Record<string, { value: string; at: string }[]>>({});
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [tests, setTests] = useState<CatalogTest[]>([]);
  const [requested, setRequested] = useState<string[]>([]);
  const [referrals, setReferrals] = useState<
    { id: string; partner_name: string; status: string; test_ids: string[] }[]
  >([]);
  const [signature, setSignature] = useState<Signature>(null);
  const [password, setPassword] = useState("");
  const [signing, setSigning] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [entry, setEntry] = useState<{ testId: string; value: string; comment: string } | null>(
    null,
  );
  const [callFor, setCallFor] = useState<Alert | null>(null);
  // Entry sheet: every requested test still without a result, in report order.
  const [sheet, setSheet] = useState<Record<string, string> | null>(null);
  const [calledTo, setCalledTo] = useState("");
  const [smsInfo, setSmsInfo] = useState<{ pin: string; token: string; smsQueued: boolean } | null>(
    null,
  );

  const fail = (e: unknown) => toast.error(e instanceof Error ? t(e.message) : t("error"));

  async function refresh() {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([
        listFn({ data: { sampleId } }),
        sigFn({ data: { sampleId } }),
      ]);
      setResults(r.results as Result[]);
      setHistory(r.history);
      setAlerts(r.alerts as Alert[]);
      setTests(r.tests as CatalogTest[]);
      setRequested(r.requested as string[]);
      setReferrals(r.referrals);
      setSignature(s.signature as Signature);
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      setSmsInfo(null);
      refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sampleId]);

  const active = signature && !signature.revoked_at;
  const pending = results.filter((r) => !r.technical_validated_at);
  // Requested tests without a result yet come first in the manual entry.
  const missing = requested.filter((id) => !results.some((r) => r.test_id === id));
  const order = catalogOrder<CatalogTest>(LAB_SECTIONS);
  const entryTests = [...tests].sort(
    (a, b) => Number(missing.includes(b.id)) - Number(missing.includes(a.id)) || order(a, b),
  );
  const testById = new Map(tests.map((x) => [x.id, x]));
  const sheetTests = missing
    .map((id) => testById.get(id))
    .filter((x): x is CatalogTest => !!x)
    .sort(order);
  // Results in the report's order: family, then position in the family.
  const rank = (r: Result) => {
    const x = r.test_id ? testById.get(r.test_id) : undefined;
    return x
      ? LAB_SECTIONS.indexOf(x.section as (typeof LAB_SECTIONS)[number]) * 100000 + x.position
      : 1e9;
  };
  const orderedResults = [...results].sort((a, b) => rank(a) - rank(b));

  async function handleSign() {
    if (!password) {
      toast.error(t("lab_password_required"));
      return;
    }
    setSigning(true);
    try {
      const res = await signFn({ data: { sampleId, password } });
      toast.success(t("lab_signature_saved"));
      setSmsInfo({ pin: res.pin, token: res.token, smsQueued: res.smsQueued });
      setPassword("");
      await refresh();
    } catch (e) {
      fail(e);
    } finally {
      setSigning(false);
    }
  }

  async function handleRevoke() {
    if (reason.trim().length < 3) {
      toast.error(t("lab_reason_min"));
      return;
    }
    try {
      await revokeFn({ data: { sampleId, reason } });
      toast.success(t("lab_signature_revoked"));
      setReason("");
      setRevokeOpen(false);
      await refresh();
    } catch (e) {
      fail(e);
    }
  }

  async function handleValidate() {
    try {
      const res = await validateFn({ data: { sampleId } });
      toast.success(t("lis_validated_n").replace("{n}", String(res.validated)));
      await refresh();
    } catch (e) {
      fail(e);
    }
  }

  async function handleEntry() {
    if (!entry?.testId || !entry.value.trim()) {
      toast.error(t("lis_entry_required"));
      return;
    }
    try {
      const res = await enterFn({
        data: {
          sampleId,
          entries: [{ testId: entry.testId, value: entry.value, comment: entry.comment || null }],
        },
      });
      toast.success(res.critical ? t("lis_entry_critical") : t("lis_entry_saved"));
      setEntry(null);
      await refresh();
    } catch (e) {
      fail(e);
    }
  }

  async function handleSheet() {
    const entries = Object.entries(sheet ?? {})
      .filter(([, v]) => v.trim())
      .map(([testId, value]) => ({ testId, value: value.trim(), comment: null }));
    if (!entries.length) {
      toast.error(t("lis_entry_required"));
      return;
    }
    try {
      const res = await enterFn({ data: { sampleId, entries } });
      toast.success(res.critical ? t("lis_entry_critical") : t("lis_entry_saved"));
      setSheet(null);
      await refresh();
    } catch (e) {
      fail(e);
    }
  }

  async function handleCall() {
    if (!callFor) return;
    const { error } = await supabase.rpc("record_critical_call", {
      _alert_id: callFor.id,
      _called_to: calledTo.trim(),
      _note: null,
    });
    if (error) {
      toast.error(t(/lab_err_\w+/.exec(error.message)?.[0] ?? "error"));
      return;
    }
    setCallFor(null);
    setCalledTo("");
    await refresh();
  }

  const flagVariant = (r: Result) =>
    r.critical ? "destructive" : r.flag === "H" || r.flag === "L" ? "secondary" : "outline";

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck2 className="size-5" /> {t("lab_results_title")} — {sampleCode}
            </DialogTitle>
          </DialogHeader>

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="space-y-4">
              {alerts.length > 0 && (
                <div
                  className="space-y-2 rounded border border-destructive/40 bg-destructive/5 p-3 text-sm"
                  role="alert"
                >
                  <p className="flex items-center gap-2 font-medium text-destructive">
                    <AlertTriangle className="size-4" /> {t("lis_critical_title")}
                  </p>
                  {alerts.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <b>{a.analyte}</b>{" "}
                        <span dir="ltr">
                          {a.value} {a.unit ?? ""}
                        </span>{" "}
                        ({a.flag}) ·{" "}
                        {a.doctor_notified_at ? t("lis_doctor_notified") : t("lis_no_doctor")}
                      </span>
                      {a.called_at ? (
                        <span className="text-xs text-muted-foreground">
                          {t("lis_called")} {a.called_to} · {formatDateTime(a.called_at, lang)}
                        </span>
                      ) : (
                        !active && (
                          <Button size="sm" variant="outline" onClick={() => setCallFor(a)}>
                            <PhoneCall className="size-4" /> {t("lis_record_call")}
                          </Button>
                        )
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="max-h-80 overflow-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/50 text-start">
                    <tr>
                      <th className="p-2">{t("res_analyte")}</th>
                      <th className="p-2">{t("res_value")}</th>
                      <th className="p-2">{t("res_ref")}</th>
                      <th className="p-2">{t("lis_previous")}</th>
                      <th className="p-2">{t("lis_validation")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-6 text-center text-muted-foreground">
                          {t("lab_no_device_results")}
                        </td>
                      </tr>
                    ) : (
                      orderedResults.map((r, i) => {
                        const prev = r.test_id ? (history[r.test_id] ?? []) : [];
                        const sec = r.test_id ? testById.get(r.test_id)?.section : undefined;
                        const prevSec = orderedResults[i - 1]?.test_id
                          ? testById.get(orderedResults[i - 1].test_id!)?.section
                          : undefined;
                        return (
                          <Fragment key={r.id}>
                            {sec && (i === 0 || sec !== prevSec) && (
                              <tr className="bg-muted/50">
                                <td colSpan={5} className="p-1.5 text-xs font-semibold uppercase">
                                  {t(`lis_section_${sec}`)}
                                </td>
                              </tr>
                            )}
                            <tr className="border-b align-top last:border-0">
                              <td className="p-2 font-medium">
                                {r.analyte}
                                {r.referral_id && (
                                  <p className="text-xs font-normal text-muted-foreground">
                                    {t("ref_performed_by").replace(
                                      "{lab}",
                                      referrals.find((x) => x.id === r.referral_id)?.partner_name ??
                                        "",
                                    )}
                                  </p>
                                )}
                                {r.comment && (
                                  <p className="text-xs font-normal text-muted-foreground">
                                    {r.comment}
                                  </p>
                                )}
                              </td>
                              <td className="p-2">
                                <span
                                  dir="ltr"
                                  className={r.critical ? "font-bold text-destructive" : ""}
                                >
                                  {r.value} {r.unit ?? ""}
                                </span>{" "}
                                {r.flag && <Badge variant={flagVariant(r)}>{r.flag}</Badge>}
                                {r.analyzer_flag && r.analyzer_flag !== r.flag && (
                                  <p className="text-xs text-muted-foreground">
                                    {t("lis_analyzer_flag")} {r.analyzer_flag}
                                  </p>
                                )}
                              </td>
                              <td className="p-2 text-muted-foreground" dir="ltr">
                                {r.ref_text ??
                                  (r.ref_low !== null && r.ref_high !== null
                                    ? `${r.ref_low} – ${r.ref_high}`
                                    : "—")}
                              </td>
                              <td className="p-2 text-xs">
                                {prev.length === 0
                                  ? "—"
                                  : prev.map((p, i) => (
                                      <div key={i}>
                                        <span dir="ltr">{p.value}</span>{" "}
                                        <span className="text-muted-foreground">
                                          {formatDate(p.at, lang)}
                                        </span>
                                      </div>
                                    ))}
                                {r.delta_failed && (
                                  <p className="flex items-center gap-1 text-destructive">
                                    <TrendingUp className="size-3" /> {t("lis_delta")}
                                    {r.delta_change_percent !== null
                                      ? ` ${r.delta_change_percent} %`
                                      : ""}
                                  </p>
                                )}
                              </td>
                              <td className="p-2 text-xs">
                                {r.technical_validated_at ? (
                                  <span className="flex items-center gap-1">
                                    <CheckCircle2 className="size-3 text-success" />
                                    {r.autoverified
                                      ? t("lis_autoverified")
                                      : t("lis_tech_validated")}
                                  </span>
                                ) : (
                                  <>
                                    <Badge variant="secondary">{t("lis_to_validate")}</Badge>
                                    {r.hold_reasons
                                      .filter((h) => h !== "not_enabled")
                                      .map((h) => (
                                        <p key={h} className="text-muted-foreground">
                                          {t(`lis_hold_${h}`)}
                                        </p>
                                      ))}
                                  </>
                                )}
                                <p className="mt-1">
                                  <Badge variant="outline">{statusLabel(t, r.status)}</Badge>
                                </p>
                              </td>
                            </tr>
                          </Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {!active && (
                <div className="flex flex-wrap gap-2">
                  {tests.length > 0 && (
                    <Button
                      variant="outline"
                      onClick={() => setEntry({ testId: missing[0] ?? "", value: "", comment: "" })}
                    >
                      <Plus className="size-4" /> {t("lis_manual_entry")}
                    </Button>
                  )}
                  {sheetTests.length > 0 && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        setSheet(Object.fromEntries(sheetTests.map((x) => [x.id, ""])))
                      }
                    >
                      <ClipboardList className="size-4" />{" "}
                      {t("lis_entry_sheet").replace("{n}", String(sheetTests.length))}
                    </Button>
                  )}
                  {pending.length > 0 && (
                    <Button onClick={handleValidate}>
                      <CheckCircle2 className="size-4" />{" "}
                      {t("lis_tech_validate").replace("{n}", String(pending.length))}
                    </Button>
                  )}
                </div>
              )}

              {sheet && (
                <div className="space-y-2 rounded border p-3">
                  <p className="text-sm font-medium">{t("lis_entry_sheet_title")}</p>
                  <div className="max-h-96 space-y-2 overflow-y-auto">
                    {sheetTests.map((x, i) => (
                      <Fragment key={x.id}>
                        {(i === 0 || sheetTests[i - 1].section !== x.section) && (
                          <p className="pt-1 text-xs font-semibold uppercase text-muted-foreground">
                            {t(`lis_section_${x.section}`)}
                          </p>
                        )}
                        <div className="grid items-center gap-2 sm:grid-cols-[1fr_14rem]">
                          <Label htmlFor={`sh-${x.id}`}>
                            {testName(x, lang)}
                            {x.unit && (
                              <span className="ms-1 text-xs text-muted-foreground" dir="ltr">
                                ({x.unit})
                              </span>
                            )}
                          </Label>
                          <ValueInput
                            id={`sh-${x.id}`}
                            test={x}
                            value={sheet[x.id] ?? ""}
                            onChange={(v) => setSheet({ ...sheet, [x.id]: v })}
                          />
                        </div>
                      </Fragment>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => setSheet(null)}>
                      {t("cancel")}
                    </Button>
                    <Button onClick={handleSheet}>{t("save")}</Button>
                  </div>
                </div>
              )}

              {entry && (
                <div className="grid gap-2 rounded border p-3 sm:grid-cols-[1fr_9rem_1fr_auto] sm:items-end">
                  <div className="space-y-1">
                    <Label htmlFor="me-test">{t("lis_test_name")}</Label>
                    <Select
                      value={entry.testId}
                      onValueChange={(v) => setEntry({ ...entry, testId: v })}
                    >
                      <SelectTrigger id="me-test">
                        <SelectValue placeholder={t("lis_choose_test")} />
                      </SelectTrigger>
                      <SelectContent>
                        {entryTests.map((x) => (
                          <SelectItem key={x.id} value={x.id}>
                            {missing.includes(x.id) ? "• " : ""}
                            {x.code} — {testName(x, lang)}
                            {referrals.some((f) => f.test_ids.includes(x.id))
                              ? ` (${referrals.find((f) => f.test_ids.includes(x.id))!.partner_name})`
                              : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="me-value">{t("res_value")}</Label>
                    <ValueInput
                      id="me-value"
                      test={testById.get(entry.testId)}
                      value={entry.value}
                      onChange={(v) => setEntry({ ...entry, value: v })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="me-comment">{t("lis_comment")}</Label>
                    <Input
                      id="me-comment"
                      value={entry.comment}
                      onChange={(e) => setEntry({ ...entry, comment: e.target.value })}
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setEntry(null)}>
                      {t("cancel")}
                    </Button>
                    <Button onClick={handleEntry}>{t("save")}</Button>
                  </div>
                </div>
              )}

              {active ? (
                <div className="rounded border border-success/30 bg-success/5 p-3 text-sm">
                  <div className="flex items-center gap-2 font-medium">
                    <ShieldCheck className="size-4 text-success" />
                    {t("lab_signed_on")} {formatDateTime(signature!.signed_at, lang)}
                  </div>
                  <div className="mt-1 break-all font-mono text-xs text-muted-foreground">
                    {signature!.signature_hash.slice(0, 32)}…
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() => setRevokeOpen(true)}
                  >
                    <RotateCcw className="me-1 size-3" /> {t("common_revoke")}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2 rounded border p-3">
                  <p className="text-xs text-muted-foreground">{t("lis_sign_hint")}</p>
                  <Label htmlFor="bio-pw">{t("lab_biologist_password")}</Label>
                  <Input
                    id="bio-pw"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <Button
                    onClick={handleSign}
                    disabled={signing || results.length === 0 || pending.length > 0}
                  >
                    {signing && <Loader2 className="me-2 size-4 animate-spin" />}
                    <ShieldCheck className="me-1 size-4" /> {t("lab_sign_release")}
                  </Button>
                  {results.length === 0 && (
                    <p className="text-xs text-muted-foreground">{t("lab_nothing_to_sign")}</p>
                  )}
                  {pending.length > 0 && (
                    <p className="text-xs text-muted-foreground">{t("lab_err_not_validated")}</p>
                  )}
                </div>
              )}

              {smsInfo && (
                <div className="rounded border border-info/30 bg-info/5 p-3 text-sm">
                  <p className="font-medium">{t("lab_patient_access_created")}</p>
                  <p className="mt-1">
                    PIN: <span className="font-mono">{smsInfo.pin}</span>
                    {" • "}
                    {t("lab_link_label")}{" "}
                    <span className="font-mono break-all">/r/{smsInfo.token}</span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {smsInfo.smsQueued ? t("lab_sms_queued") : t("lab_no_phone_pin")}
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              {t("common_close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("lab_revoke_signature")}</DialogTitle>
          </DialogHeader>
          <Label htmlFor="rv-reason">{t("dash_reason")}</Label>
          <Textarea id="rv-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRevokeOpen(false)}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" onClick={handleRevoke}>
              {t("common_confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!callFor} onOpenChange={(o) => !o && setCallFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("lis_record_call")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{t("lis_call_desc")}</p>
          <Label htmlFor="call-to">{t("lis_called_to")}</Label>
          <Input id="call-to" value={calledTo} onChange={(e) => setCalledTo(e.target.value)} />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCallFor(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={handleCall}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Value of a parameter: list of answers, free text or a number. */
function ValueInput({
  id,
  test,
  value,
  onChange,
}: {
  id: string;
  test: CatalogTest | undefined;
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  if (test?.result_type === "choice" && test.choices.length)
    return (
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder={t("lis_choose_answer")} />
        </SelectTrigger>
        <SelectContent>
          {test.choices.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  if (test?.result_type === "text")
    return <Textarea id={id} rows={2} value={value} onChange={(e) => onChange(e.target.value)} />;
  return (
    <Input
      id={id}
      dir="ltr"
      inputMode="decimal"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
