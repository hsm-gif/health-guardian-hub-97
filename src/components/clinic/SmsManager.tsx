import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MessageSquareText, Send, ShieldAlert, Loader2, CheckCircle2 } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

type Settings = {
  id: string;
  clinic_id: string;
  status: "pending" | "active" | "suspended" | "rejected";
  billing_mode: "per_message" | "subscription";
  monthly_quota: number;
  used_this_month: number;
  unit_cost: number;
  currency: string;
  sender_name: string | null;
};

type Template = { id: string; kind: string; body: string; active: boolean };

type Recipient = {
  id: string; // arbitrary unique id (patient.id or appointment.id)
  name: string;
  phone: string;
  context: string; // e.g. "RDV 24/05 10h"
  related_type?: string;
  related_id?: string;
};

const TEMPLATE_KINDS = [
  { value: "appointment_confirm", label: "sms_tpl_confirm_label", default: "sms_tpl_confirm_body" },
  {
    value: "appointment_reminder",
    label: "sms_tpl_reminder_label",
    default: "sms_tpl_reminder_body",
  },
  { value: "lab_ready", label: "sms_tpl_lab_label", default: "sms_tpl_lab_body" },
];

export function SmsManager({ clinicId, clinicName }: { clinicId: string; clinicName: string }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    billing_mode: "per_message",
    monthly_quota: 200,
    sender_name: "",
  });

  // send dialog
  const [sendOpen, setSendOpen] = useState(false);
  const [sendKind, setSendKind] = useState("appointment_reminder");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bodyEdit, setBodyEdit] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    load();
  }, [clinicId]);

  async function load() {
    setLoading(true);
    const [{ data: s }, { data: t }] = await Promise.all([
      supabase.from("clinic_sms_settings").select("*").eq("clinic_id", clinicId).maybeSingle(),
      supabase.from("sms_templates").select("*").eq("clinic_id", clinicId),
    ]);
    setSettings(s as Settings | null);
    setTemplates((t as Template[]) ?? []);
    setLoading(false);
  }

  async function requestActivation() {
    if (!user) return;
    const { error } = await supabase.from("clinic_sms_settings").insert({
      clinic_id: clinicId,
      status: "pending",
      billing_mode: reqForm.billing_mode,
      monthly_quota: reqForm.monthly_quota,
      sender_name: reqForm.sender_name || clinicName,
      requested_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success(t("sms_request_sent"));
    setReqOpen(false);
    load();
  }

  async function saveTemplate(kind: string, body: string) {
    const existing = templates.find((t) => t.kind === kind);
    if (existing) {
      const { error } = await supabase.from("sms_templates").update({ body }).eq("id", existing.id);
      if (error) return toast.error(error.message);
    } else {
      const { error } = await supabase
        .from("sms_templates")
        .insert({ clinic_id: clinicId, kind, body, active: true });
      if (error) return toast.error(error.message);
    }
    toast.success(t("sms_template_saved"));
    load();
  }

  async function openSendDialog(kind: string) {
    setSendKind(kind);
    const tpl = templates.find((t) => t.kind === kind);
    const defaultBody = t(TEMPLATE_KINDS.find((k) => k.value === kind)?.default || "");
    setBodyEdit(tpl?.body || defaultBody);

    // Load recipients depending on kind
    let recs: Recipient[] = [];
    if (kind === "appointment_confirm" || kind === "appointment_reminder") {
      // upcoming appointments (next 7 days) for current doctor
      const { data } = await supabase
        .from("appointments")
        .select("id, patient_name, patient_phone, requested_at")
        .eq("doctor_id", user!.id)
        .gte("requested_at", new Date().toISOString())
        .lte("requested_at", new Date(Date.now() + 7 * 86400000).toISOString())
        .order("requested_at");
      recs = (data ?? [])
        .filter((a) => a.patient_phone)
        .map((a) => ({
          id: a.id,
          name: a.patient_name,
          phone: a.patient_phone,
          context: `${t("common_appointment_short")} ${formatDateTime(a.requested_at, lang)}`,
          related_type: "appointment",
          related_id: a.id,
        }));
    } else if (kind === "lab_ready") {
      const { data } = await supabase
        .from("lab_samples")
        .select("id, patient_name, patient_id, status")
        .eq("status", "ready")
        .limit(100);
      const patientIds = [
        ...new Set((data ?? []).map((s) => s.patient_id).filter((id): id is string => Boolean(id))),
      ];
      const phoneMap = new Map<string, string>();
      if (patientIds.length) {
        const { data: pts } = await supabase
          .from("patients")
          .select("id, phone")
          .in("id", patientIds);
        (pts ?? []).forEach((p: any) => {
          if (p.phone) phoneMap.set(p.id, p.phone);
        });
      }
      recs = (data ?? [])
        .map((s) => ({
          id: s.id,
          name: s.patient_name,
          phone: s.patient_id ? phoneMap.get(s.patient_id) || "" : "",
          context: t("sms_lab_ready"),
          related_type: "lab_sample",
          related_id: s.id,
        }))
        .filter((r: Recipient) => r.phone);
    }
    setRecipients(recs);
    setSelected(new Set(recs.map((r) => r.id))); // all checked by default
    setSendOpen(true);
  }

  function renderBody(r: Recipient): string {
    const dt = r.context.replace("RDV ", "");
    return bodyEdit
      .replaceAll("{patient}", r.name)
      .replaceAll("{clinic}", clinicName)
      .replaceAll("{date}", dt.split(" ")[0] || "")
      .replaceAll("{heure}", dt.split(" ")[1] || "");
  }

  const cost = useMemo(
    () => (settings ? selected.size * Number(settings.unit_cost || 0) : 0),
    [selected.size, settings],
  );
  const remaining = settings ? Math.max(0, settings.monthly_quota - settings.used_this_month) : 0;
  const overQuota = settings && selected.size > remaining;

  async function sendBatch() {
    if (!user || !settings) return;
    if (selected.size === 0) return toast.error(t("sms_no_recipient"));
    if (overQuota) return toast.error(fmt(t("sms_quota_exceeded_left"), { n: remaining }));
    setSending(true);
    const rows = recipients
      .filter((r) => selected.has(r.id))
      .map((r) => ({
        clinic_id: clinicId,
        to_phone: r.phone,
        to_name: r.name,
        body: renderBody(r),
        kind: sendKind,
        related_type: r.related_type || null,
        related_id: r.related_id || null,
        status: "queued",
        cost_estimate: settings.unit_cost,
        currency: settings.currency,
        created_by: user.id,
      }));
    const { error } = await supabase.from("sms_messages").insert(rows);
    if (error) {
      setSending(false);
      return toast.error(error.message);
    }
    // increment used_this_month (best-effort; admin can reconcile)
    await supabase
      .from("clinic_sms_settings")
      .update({ used_this_month: settings.used_this_month + rows.length })
      .eq("id", settings.id);
    setSending(false);
    setSendOpen(false);
    toast.success(fmt(t("sms_queued"), { n: rows.length }));
    load();
  }

  if (loading)
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );

  // Not requested yet
  if (!settings) {
    return (
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center gap-3">
            <MessageSquareText className="h-6 w-6 text-primary" />
            <div>
              <h3 className="font-semibold">{t("sms_title")}</h3>
              <p className="text-sm text-muted-foreground">{t("sms_subtitle")}</p>
            </div>
          </div>
          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <p>{t("sms_billed_note")}</p>
          </div>
          <Dialog open={reqOpen} onOpenChange={setReqOpen}>
            <DialogTrigger asChild>
              <Button>{t("sms_request_activation")}</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("sms_activation_title")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t("sms_billing_mode")}</Label>
                  <Select
                    value={reqForm.billing_mode}
                    onValueChange={(v) => setReqForm({ ...reqForm, billing_mode: v })}
                  >
                    <SelectTrigger aria-label={t("sms_billing_mode")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="per_message">{t("sms_per_message")}</SelectItem>
                      <SelectItem value="subscription">{t("sms_monthly")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("sms_volume")}</Label>
                  <Input
                    aria-label={t("sms_volume")}
                    type="number"
                    min={50}
                    value={reqForm.monthly_quota}
                    onChange={(e) =>
                      setReqForm({ ...reqForm, monthly_quota: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <Label>{t("sms_sender_name")}</Label>
                  <Input
                    aria-label={t("sms_sender_name")}
                    maxLength={11}
                    value={reqForm.sender_name}
                    onChange={(e) => setReqForm({ ...reqForm, sender_name: e.target.value })}
                    placeholder={clinicName.slice(0, 11)}
                  />
                </div>
                <Button onClick={requestActivation} className="w-full">
                  {t("submit_request")}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-5 w-5 text-primary" />
              <span className="font-semibold">{t("sms_title")}</span>
              <Badge
                variant={
                  settings.status === "active"
                    ? "default"
                    : settings.status === "pending"
                      ? "outline"
                      : "destructive"
                }
              >
                {settings.status === "active"
                  ? t("sms_status_active")
                  : settings.status === "pending"
                    ? t("status_pending")
                    : settings.status === "rejected"
                      ? t("status_rejected")
                      : t("st_suspended")}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("sms_quota")} <strong>{settings.used_this_month}</strong> /{" "}
              {settings.monthly_quota} {t("sms_this_month")} —{" "}
              {settings.billing_mode === "per_message"
                ? `${settings.unit_cost} ${settings.currency}/SMS`
                : t("sms_subscription")}
            </p>
          </div>
          {settings.status === "pending" && (
            <div className="text-sm text-muted-foreground flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4" /> {t("sms_waiting_validation")}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Templates */}
      <div className="space-y-3">
        <h4 className="text-sm font-semibold">{t("sms_templates")}</h4>
        {TEMPLATE_KINDS.map((k) => {
          const tpl = templates.find((t) => t.kind === k.value);
          return (
            <TemplateEditor
              key={k.value}
              label={t(k.label)}
              defaultBody={tpl?.body || t(k.default)}
              onSave={(body) => saveTemplate(k.value, body)}
              onSend={() => openSendDialog(k.value)}
              canSend={settings.status === "active"}
            />
          );
        })}
      </div>

      {/* Send dialog with patient checkboxes */}
      <Dialog open={sendOpen} onOpenChange={setSendOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("sms_send_validation")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("sms_content")}</Label>
              <Textarea
                aria-label={t("sms_content")}
                value={bodyEdit}
                onChange={(e) => setBodyEdit(e.target.value)}
                rows={3}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                {t("sms_variables")} {"{patient}, {clinic}, {date}, {heure}"}
              </p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <Label>
                  {fmt(t("sms_recipients_n"), { n: selected.size, total: recipients.length })}
                </Label>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelected(new Set(recipients.map((r) => r.id)))}
                  >
                    {t("sms_check_all")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                    {t("sms_uncheck_all")}
                  </Button>
                </div>
              </div>
              <div className="max-h-72 overflow-auto rounded-lg border">
                {recipients.length === 0 && (
                  <p className="p-4 text-sm text-muted-foreground text-center">
                    {t("sms_no_eligible")}
                  </p>
                )}
                {recipients.map((r) => (
                  <label
                    key={r.id}
                    className="flex items-start gap-2 border-b p-2 last:border-0 hover:bg-muted/30 cursor-pointer"
                  >
                    <Checkbox
                      checked={selected.has(r.id)}
                      onCheckedChange={(c) => {
                        const next = new Set(selected);
                        if (c) next.add(r.id);
                        else next.delete(r.id);
                        setSelected(next);
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">
                        {r.name} <span className="text-xs text-muted-foreground">— {r.phone}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">{r.context}</p>
                      <p className="text-[11px] italic text-muted-foreground line-clamp-1 mt-0.5">
                        {renderBody(r)}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-muted/40 p-3 text-sm">
              <div>
                <p>
                  {selected.size} {t("sms_selected")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("sms_estimated_cost")}{" "}
                  <strong>
                    {cost.toFixed(2)} {settings.currency}
                  </strong>
                </p>
              </div>
              <Button onClick={sendBatch} disabled={sending || selected.size === 0 || !!overQuota}>
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {overQuota ? t("sms_quota_exceeded") : t("common_send")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplateEditor({
  label,
  defaultBody,
  onSave,
  onSend,
  canSend,
}: {
  label: string;
  defaultBody: string;
  onSave: (body: string) => void;
  onSend: () => void;
  canSend: boolean;
}) {
  const { t } = useI18n();
  const [body, setBody] = useState(defaultBody);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    setBody(defaultBody);
    setDirty(false);
  }, [defaultBody]);

  return (
    <Card>
      <CardContent className="space-y-2 p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">{label}</p>
          <div className="flex gap-2">
            {dirty && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onSave(body);
                  setDirty(false);
                }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> {t("save")}
              </Button>
            )}
            <Button size="sm" disabled={!canSend} onClick={onSend}>
              <Send className="h-3.5 w-3.5" /> {t("common_send")}
            </Button>
          </div>
        </div>
        <Textarea
          aria-label={t("a11y_message_text")}
          value={body}
          rows={2}
          onChange={(e) => {
            setBody(e.target.value);
            setDirty(true);
          }}
        />
      </CardContent>
    </Card>
  );
}
