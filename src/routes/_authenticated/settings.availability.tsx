import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Loader2, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Doctor's hours, consultation reasons and time off (É5 / 3.2). They drive the
// free slots of the booking page and the directory (src/lib/slots.ts).
export const Route = createFileRoute("/_authenticated/settings/availability")({
  component: AvailabilityPage,
});

// Saturday first: the Algerian working week.
const WEEK = [6, 0, 1, 2, 3, 4, 5] as const;
const DAY_KEYS = [
  "common_day_sun",
  "common_day_mon",
  "common_day_tue",
  "common_day_wed",
  "common_day_thu",
  "common_day_fri",
  "common_day_sat",
];
const hhmm = (t: string) => t.slice(0, 5);
/** <input type="datetime-local"> value read as Algerian time (UTC+1). */
const algiersToIso = (local: string) => new Date(`${local}:00+01:00`).toISOString();

function AvailabilityPage() {
  const { t, lang } = useI18n();
  const { user, isDoctor, isAssistant } = useAuth();
  const qc = useQueryClient();
  // A secretary manages the hours of the doctors who delegated their agenda (É5 / 3.6).
  const { data: assisted = [] } = useQuery({
    queryKey: ["my-secretariat"],
    enabled: isAssistant,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_secretariat_links");
      if (error) throw error;
      return (data ?? []).filter((l) => l.assistant_id === user?.id);
    },
  });
  const [doctorId, setDoctorId] = useState<string | null>(null);
  const uid = doctorId ?? (isDoctor ? user?.id : assisted[0]?.doctor_id);

  const { data, isLoading } = useQuery({
    queryKey: ["my-availability", uid],
    enabled: !!uid,
    queryFn: async () => {
      const [a, r, o] = await Promise.all([
        supabase.from("doctor_availability").select("*").eq("doctor_id", uid!).order("start_time"),
        supabase.from("consultation_reasons").select("*").eq("doctor_id", uid!).order("sort_order"),
        supabase
          .from("doctor_time_off")
          .select("*")
          .eq("doctor_id", uid!)
          .gt("ends_at", new Date().toISOString())
          .order("starts_at"),
      ]);
      return { availability: a.data ?? [], reasons: r.data ?? [], timeOff: o.data ?? [] };
    },
  });
  const reload = () => qc.invalidateQueries({ queryKey: ["my-availability", uid] });
  const done = (error: { message: string } | null) => {
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    reload();
  };

  const [win, setWin] = useState({ weekday: "6", start: "09:00", end: "12:00", slot: "30" });
  const [reason, setReason] = useState({ label: "", label_ar: "", duration: "30" });
  const [off, setOff] = useState({ start: "", end: "", reason: "" });

  const addWindow = async () => {
    if (!uid || win.end <= win.start) return toast.error(t("av_bad_hours"));
    const { error } = await supabase.from("doctor_availability").insert({
      doctor_id: uid,
      weekday: Number(win.weekday),
      start_time: win.start,
      end_time: win.end,
      slot_minutes: Number(win.slot),
    });
    done(error);
  };
  const addReason = async () => {
    if (!uid || !reason.label.trim()) return toast.error(t("av_reason_required"));
    const { error } = await supabase.from("consultation_reasons").insert({
      doctor_id: uid,
      label: reason.label.trim(),
      label_ar: reason.label_ar.trim() || null,
      duration_minutes: Number(reason.duration),
      sort_order: (data?.reasons.length ?? 0) * 10,
    });
    if (!error) setReason({ label: "", label_ar: "", duration: "30" });
    done(error);
  };
  const addTimeOff = async () => {
    if (!uid || !off.start || !off.end || off.end <= off.start)
      return toast.error(t("av_bad_hours"));
    const { error } = await supabase.from("doctor_time_off").insert({
      doctor_id: uid,
      starts_at: algiersToIso(off.start),
      ends_at: algiersToIso(off.end),
      reason: off.reason.trim() || null,
    });
    if (!error) setOff({ start: "", end: "", reason: "" });
    done(error);
  };
  const remove = async (
    table: "doctor_availability" | "consultation_reasons" | "doctor_time_off",
    id: string,
  ) => {
    const { error } = await supabase.from(table).delete().eq("id", id);
    done(error);
  };

  if (isLoading || !data) return <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />;

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <CalendarClock className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_availability")}</h1>
          <p className="text-sm text-muted-foreground">
            {data.availability.length ? t("av_intro") : t("av_intro_default")}
          </p>
        </div>
      </div>

      {assisted.length > 0 && (
        <Select value={uid ?? ""} onValueChange={setDoctorId}>
          <SelectTrigger className="w-72" aria-label={t("doctor")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {isDoctor && user && <SelectItem value={user.id}>{t("sec_myself")}</SelectItem>}
            {assisted.map((d) => (
              <SelectItem key={d.doctor_id} value={d.doctor_id}>
                {d.doctor_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("av_hours")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {WEEK.map((d) => {
            const rows = data.availability.filter((a) => a.weekday === d);
            return (
              <div
                key={d}
                className="flex flex-wrap items-center gap-2 border-b pb-2 last:border-0"
              >
                <span className="w-24 font-medium">{t(DAY_KEYS[d])}</span>
                {rows.length === 0 && (
                  <span className="text-sm text-muted-foreground">{t("av_closed")}</span>
                )}
                {rows.map((a) => (
                  <span
                    key={a.id}
                    className="flex items-center gap-1 rounded-md border px-2 py-1 text-sm"
                  >
                    <span className="num-ltr">
                      {hhmm(a.start_time)}–{hhmm(a.end_time)}
                    </span>
                    <span className="text-muted-foreground">· {a.slot_minutes} min</span>
                    <button
                      type="button"
                      onClick={() => remove("doctor_availability", a.id)}
                      aria-label={t("delete")}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            );
          })}
          <div className="grid gap-2 sm:grid-cols-5">
            <Select value={win.weekday} onValueChange={(v) => setWin({ ...win, weekday: v })}>
              <SelectTrigger aria-label={t("av_day")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEEK.map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {t(DAY_KEYS[d])}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              type="time"
              aria-label={t("common_start")}
              value={win.start}
              onChange={(e) => setWin({ ...win, start: e.target.value })}
            />
            <Input
              type="time"
              aria-label={t("common_end")}
              value={win.end}
              onChange={(e) => setWin({ ...win, end: e.target.value })}
            />
            <Select value={win.slot} onValueChange={(v) => setWin({ ...win, slot: v })}>
              <SelectTrigger aria-label={t("av_slot")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[10, 15, 20, 30, 45, 60].map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {fmt(t("av_slot_minutes"), { n: m })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button onClick={addWindow}>
              <Plus className="h-4 w-4" /> {t("common_add")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("av_reasons")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("av_reasons_desc")}</p>
          {data.reasons.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 border-b pb-2">
              <span>
                {r.label}
                {r.label_ar && <span className="text-muted-foreground"> · {r.label_ar}</span>}
                <span className="text-muted-foreground"> · {r.duration_minutes} min</span>
              </span>
              <div className="flex items-center gap-2">
                <Switch
                  checked={r.active}
                  aria-label={t("active")}
                  onCheckedChange={async (v) => {
                    const { error } = await supabase
                      .from("consultation_reasons")
                      .update({ active: v })
                      .eq("id", r.id);
                    done(error);
                  }}
                />
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => remove("consultation_reasons", r.id)}
                  aria-label={t("delete")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-[2fr_2fr_1fr_auto]">
            <Input
              placeholder={t("av_reason_ph")}
              value={reason.label}
              onChange={(e) => setReason({ ...reason, label: e.target.value })}
            />
            <Input
              dir="rtl"
              placeholder={t("av_reason_ar_ph")}
              value={reason.label_ar}
              onChange={(e) => setReason({ ...reason, label_ar: e.target.value })}
            />
            <Input
              type="number"
              min={5}
              max={240}
              aria-label={t("av_duration")}
              value={reason.duration}
              onChange={(e) => setReason({ ...reason, duration: e.target.value })}
            />
            <Button onClick={addReason}>
              <Plus className="h-4 w-4" /> {t("common_add")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("av_time_off")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.timeOff.length === 0 && (
            <p className="text-sm text-muted-foreground">{t("av_no_time_off")}</p>
          )}
          {data.timeOff.map((o) => (
            <div
              key={o.id}
              className="flex items-center justify-between gap-2 border-b pb-2 text-sm"
            >
              <span>
                {formatDateTime(o.starts_at, lang, "Africa/Algiers")} →{" "}
                {formatDateTime(o.ends_at, lang, "Africa/Algiers")}
                {o.reason && <span className="text-muted-foreground"> · {o.reason}</span>}
              </span>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => remove("doctor_time_off", o.id)}
                aria-label={t("delete")}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <Input
              type="datetime-local"
              aria-label={t("common_start")}
              value={off.start}
              onChange={(e) => setOff({ ...off, start: e.target.value })}
            />
            <Input
              type="datetime-local"
              aria-label={t("common_end")}
              value={off.end}
              onChange={(e) => setOff({ ...off, end: e.target.value })}
            />
            <Input
              placeholder={t("common_reason")}
              value={off.reason}
              onChange={(e) => setOff({ ...off, reason: e.target.value })}
            />
            <Button onClick={addTimeOff}>
              <Plus className="h-4 w-4" /> {t("common_add")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
