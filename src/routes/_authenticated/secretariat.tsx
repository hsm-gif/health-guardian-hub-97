import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Loader2, Phone, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { localeFor } from "@/lib/format";
import { statusLabel } from "@/lib/status-labels";
import { localDate } from "@/lib/slots";
import { getDoctorSlots } from "@/lib/slots.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Secretary's desk (É5 / 3.6): agenda of the doctors who delegated it, booking
// by phone on real free slots. Only non-medical appointment columns are read.
export const Route = createFileRoute("/_authenticated/secretariat")({
  component: SecretariatPage,
});

const COLUMNS =
  "id, patient_name, patient_phone, requested_at, status, reason, service_type, duration_minutes";
const DAY = 86_400_000;
const addDays = (ymd: string, n: number) =>
  new Date(Date.parse(`${ymd}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

function SecretariatPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const slotsFn = useServerFn(getDoctorSlots);

  const { data: links, isLoading: linksLoading } = useQuery({
    queryKey: ["my-secretariat"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_secretariat_links");
      if (error) throw error;
      return data ?? [];
    },
  });
  const doctors = useMemo(
    () => (links ?? []).filter((l) => l.assistant_id === user?.id),
    [links, user],
  );
  const [doctorId, setDoctorId] = useState<string>("");
  useEffect(() => {
    if (!doctorId && doctors.length) setDoctorId(doctors[0].doctor_id);
  }, [doctors, doctorId]);

  const [day, setDay] = useState(() => localDate(new Date()));
  const { data: appts, isFetching } = useQuery({
    queryKey: ["secretariat-day", doctorId, day],
    enabled: !!doctorId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("appointments")
        .select(COLUMNS)
        .eq("doctor_id", doctorId)
        .gte("requested_at", new Date(`${day}T00:00:00+01:00`).toISOString())
        .lt("requested_at", new Date(`${addDays(day, 1)}T00:00:00+01:00`).toISOString())
        .order("requested_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["secretariat-day", doctorId] });
    qc.invalidateQueries({ queryKey: ["secretariat-slots", doctorId] });
  };

  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    refresh();
  };

  // Booking by phone
  const [form, setForm] = useState({ name: "", phone: "", reasonId: "", slot: "" });
  const { data: slotsData } = useQuery({
    queryKey: ["secretariat-slots", doctorId, form.reasonId],
    enabled: !!doctorId,
    queryFn: async () => {
      const first = await slotsFn({ data: { doctorId } });
      const reason = first.reasons.find((r) => r.id === form.reasonId);
      return reason
        ? slotsFn({ data: { doctorId, durationMinutes: reason.duration_minutes } })
        : first;
    },
  });
  const daySlots = (slotsData?.slots ?? []).filter((s) => localDate(new Date(s)) === day);
  const book = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim() || !form.slot)
      return toast.error(t("sec_book_required"));
    const reason = slotsData?.reasons.find((r) => r.id === form.reasonId);
    const { error } = await supabase.from("appointments").insert({
      doctor_id: doctorId,
      patient_name: form.name.trim(),
      patient_phone: form.phone.trim(),
      requested_at: form.slot,
      status: "approved",
      service_type: "clinic_visit",
      reason: reason ? reason.label : null,
      consultation_reason_id: reason?.id ?? null,
      duration_minutes: reason?.duration_minutes ?? null,
    });
    if (error) return toast.error(error.message);
    toast.success(t("sec_booked"));
    setForm({ name: "", phone: "", reasonId: "", slot: "" });
    refresh();
  };

  const time = (iso: string) =>
    new Date(iso).toLocaleTimeString(localeFor(lang), {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Algiers",
    });
  const dayLabel = new Date(`${day}T12:00:00Z`).toLocaleDateString(localeFor(lang), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  if (linksLoading) return <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />;
  if (!doctors.length) {
    return (
      <div className="container mx-auto max-w-xl p-6 text-center text-muted-foreground">
        {t("sec_no_doctor")}
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <CalendarDays className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold">{t("nav_secretariat")}</h1>
        </div>
        {doctors.length > 1 ? (
          <Select value={doctorId} onValueChange={setDoctorId}>
            <SelectTrigger className="w-64" aria-label={t("doctor")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {doctors.map((d) => (
                <SelectItem key={d.doctor_id} value={d.doctor_id}>
                  {d.doctor_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <span className="font-medium">{doctors[0].doctor_name}</span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setDay(addDays(day, -1))}
          aria-label={t("sec_prev_day")}
        >
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
        </Button>
        <div className="flex items-center gap-2">
          <span className="font-medium capitalize">{dayLabel}</span>
          <Input
            aria-label={t("a11y_day")}
            type="date"
            className="w-40"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setDay(addDays(day, 1))}
          aria-label={t("sec_next_day")}
        >
          <ChevronRight className="h-4 w-4 rtl:rotate-180" />
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">{t("sec_agenda")}</CardTitle>
            {isFetching && <Loader2 className="h-4 w-4 animate-spin" />}
          </CardHeader>
          <CardContent className="space-y-2">
            {(appts ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">{t("no_appointments")}</p>
            )}
            {(appts ?? []).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    <span className="num-ltr me-2">{time(a.requested_at)}</span>
                    {a.patient_name}
                  </p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Phone className="h-3 w-3" />
                    <a href={`tel:${a.patient_phone}`} className="num-ltr hover:underline">
                      {a.patient_phone}
                    </a>
                    {a.reason && <span className="truncate">· {a.reason}</span>}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Badge variant="outline">{statusLabel(t, a.status)}</Badge>
                  {a.status === "pending" && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setStatus(a.id, "approved")}
                      aria-label={t("approve")}
                    >
                      <Check className="h-4 w-4" />
                    </Button>
                  )}
                  {["pending", "approved", "confirmed"].includes(a.status) && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setStatus(a.id, "completed")}
                      >
                        {t("mark_completed")}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          confirm(t("sec_confirm_cancel")) && setStatus(a.id, "cancelled")
                        }
                        aria-label={t("cancel_appointment")}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
            <Button asChild variant="link" className="px-0">
              <Link to="/clinic/queue">{t("nav_queue")}</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("sec_book_phone")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={book} className="space-y-3">
              <div>
                <Label htmlFor="sec-name">{t("patient_name")}</Label>
                <Input
                  id="sec-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="sec-phone">{t("patient_phone")}</Label>
                <Input
                  id="sec-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>
              {!!slotsData?.reasons.length && (
                <div>
                  <Label>{t("slots_reason")}</Label>
                  <Select
                    value={form.reasonId}
                    onValueChange={(v) => setForm({ ...form, reasonId: v, slot: "" })}
                  >
                    <SelectTrigger aria-label={t("slots_reason")}>
                      <SelectValue placeholder={t("slots_reason_pick")} />
                    </SelectTrigger>
                    <SelectContent>
                      {slotsData.reasons.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {lang === "ar" ? r.label_ar || r.label : r.label} · {r.duration_minutes}{" "}
                          min
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label>{t("pick_time")}</Label>
                {daySlots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("sec_no_slot_day")}</p>
                ) : (
                  <div className="grid grid-cols-4 gap-1">
                    {daySlots.map((s) => (
                      <Button
                        key={s}
                        type="button"
                        size="sm"
                        variant={form.slot === s ? "default" : "outline"}
                        onClick={() => setForm({ ...form, slot: s })}
                      >
                        <span className="num-ltr">{time(s)}</span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
              <Button type="submit" className="w-full">
                {t("sec_book")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
