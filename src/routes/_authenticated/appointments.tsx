import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import {
  CalendarIcon,
  Check,
  X,
  CheckCheck,
  Trash2,
  Copy,
  Phone,
  Mail,
  FileText,
  FlaskConical,
  Stethoscope,
  Pill,
  ChevronDown,
  ChevronUp,
  UserPlus,
  Unlink,
  Video,
} from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { startTeleconsultationFromAppointment } from "@/lib/teleconsultations.functions";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/PageHeader";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

import { LoadingState } from "@/components/common/PageStates";
import { PatientPicker, type PatientPickerValue } from "@/components/patients/PatientPicker";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/appointments")({
  component: AppointmentsPage,
});

type Appointment = {
  id: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string | null;
  reason: string | null;
  requested_at: string;
  status: string;
  created_at: string;
  patient_id: string | null;
};

type PatientLite = {
  id: string;
  full_name: string;
  phone: string | null;
};

type Enrichment = {
  patient_id: string | null;
  last_diagnosis: string | null;
  last_visit_date: string | null;
  history: { type: string; description: string }[];
  lab_count: number;
  rx_count: number;
};

const STATUS_VARIANTS: Record<string, string> = {
  pending: "bg-warning/10 text-warning-ink  ",
  approved: "bg-success/10 text-success  ",
  rejected: "bg-destructive/10 text-destructive  ",
  completed: "bg-info/10 text-info  ",
  cancelled: "bg-muted text-muted-foreground",
};

const normalizePhone = (p: string | null | undefined) =>
  (p || "").replace(/\D/g, "").replace(/^0+/, "");

const chunks = <T,>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, i * size + size),
  );

/**
 * Patients that may match the appointments shown: by id, by phone (digits
 * only, without leading zeros) and by exact name. Reading every patient of the
 * doctor stopped at 1,000 rows (P5 / A3); here only the candidates are read.
 */
async function loadMatchingPatients(
  doctorId: string,
  appts: Appointment[],
): Promise<PatientLite[]> {
  const ids = [...new Set(appts.map((a) => a.patient_id).filter((v): v is string => !!v))];
  const phones = [
    ...new Set(appts.map((a) => normalizePhone(a.patient_phone)).filter((n) => n.length >= 6)),
  ];
  const names = [
    ...new Set(appts.map((a) => (a.patient_name ?? "").trim()).filter((n) => n.length > 0)),
  ];
  const base = () =>
    supabase.from("patients").select("id, full_name, phone").eq("doctor_id", doctorId);
  const queries = [
    ...chunks(ids, 100).map((c) => base().in("id", c)),
    // Digits only: safe inside the .or() filter.
    ...chunks(phones, 40).map((c) => base().or(c.map((n) => `phone.ilike.%${n}%`).join(","))),
    ...chunks(names, 100).map((c) => base().in("full_name", c)),
  ];
  const results = await Promise.all(queries.map((q) => q.limit(1000)));
  const byId = new Map<string, PatientLite>();
  for (const r of results) for (const p of (r.data ?? []) as PatientLite[]) byId.set(p.id, p);
  return [...byId.values()];
}

function AppointmentsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const startTcFn = useServerFn(startTeleconsultationFromAppointment);
  const [items, setItems] = useState<Appointment[]>([]);
  const [patients, setPatients] = useState<PatientLite[]>([]);
  const [enrichments, setEnrichments] = useState<Record<string, Enrichment>>({});
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("upcoming");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [startingTc, setStartingTc] = useState<string | null>(null);

  const startTc = async (apptId: string) => {
    setStartingTc(apptId);
    try {
      const r = await startTcFn({ data: { appointmentId: apptId } });
      toast.success(r.reused ? t("appt_tc_reopened") : t("appt_tc_created"));
      navigate({ to: "/teleconsultation/$id", params: { id: r.teleconsultationId } });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setStartingTc(null);
    }
  };

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const [appts] = await Promise.all([
      // Last 90 days and everything ahead: read since the first appointment, the
      // oldest-first list stopped at 1,000 rows and hid the newest ones.
      supabase
        .from("appointments")
        .select("*")
        .eq("doctor_id", user.id)
        .gte("requested_at", new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString())
        .order("requested_at")
        .limit(1000),
    ]);
    const rows = (appts.data ?? []) as Appointment[];
    setItems(rows);
    setPatients(await loadMatchingPatients(user.id, rows));
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [user]);

  // Match each appointment to a patient: explicit patient_id wins, else by phone, then by name
  const matched = useMemo(() => {
    const byId = new Map<string, PatientLite>();
    const byPhone = new Map<string, PatientLite>();
    const byName = new Map<string, PatientLite>();
    for (const p of patients) {
      byId.set(p.id, p);
      const n = normalizePhone(p.phone);
      if (n) byPhone.set(n, p);
      byName.set(p.full_name.trim().toLowerCase(), p);
    }
    return items.map((a) => {
      if (a.patient_id && byId.has(a.patient_id)) return byId.get(a.patient_id)!;
      const n = normalizePhone(a.patient_phone);
      return byPhone.get(n) || byName.get(a.patient_name.trim().toLowerCase()) || null;
    });
  }, [items, patients]);

  const linkPatient = async (apptId: string, patientId: string, picked?: PatientPickerValue) => {
    const { error } = await supabase
      .from("appointments")
      .update({ patient_id: patientId })
      .eq("id", apptId);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    setItems((prev) => prev.map((a) => (a.id === apptId ? { ...a, patient_id: patientId } : a)));
    // The picked patient may not be among those already read.
    if (picked && !patients.some((p) => p.id === patientId))
      setPatients((prev) => [
        ...prev,
        { id: patientId, full_name: picked.name, phone: picked.phone ?? null },
      ]);
  };

  const unlinkPatient = async (apptId: string) => {
    const { error } = await supabase
      .from("appointments")
      .update({ patient_id: null })
      .eq("id", apptId);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    setItems((prev) => prev.map((a) => (a.id === apptId ? { ...a, patient_id: null } : a)));
    setEnrichments((prev) => {
      const n = { ...prev };
      delete n[apptId];
      return n;
    });
  };

  // Lazy-fetch enrichment for an appointment when expanded
  const fetchEnrichment = async (apptId: string, patientId: string) => {
    if (enrichments[apptId]) return;
    const [visits, hist, labs, rx] = await Promise.all([
      supabase
        .from("visits")
        .select("diagnosis, visit_date")
        .eq("patient_id", patientId)
        .order("visit_date", { ascending: false })
        .limit(1),
      supabase
        .from("medical_history")
        .select("type, description")
        .eq("patient_id", patientId)
        .limit(5),
      supabase
        .from("medical_files")
        .select("id", { count: "exact", head: true })
        .eq("patient_id", patientId)
        .eq("category", "lab"),
      supabase
        .from("prescriptions")
        .select("id", { count: "exact", head: true })
        .eq("patient_id", patientId),
    ]);
    setEnrichments((prev) => ({
      ...prev,
      [apptId]: {
        patient_id: patientId,
        last_diagnosis: visits.data?.[0]?.diagnosis ?? null,
        last_visit_date: visits.data?.[0]?.visit_date ?? null,
        history: (hist.data ?? []) as Enrichment["history"],
        lab_count: labs.count ?? 0,
        rx_count: rx.count ?? 0,
      },
    }));
  };

  const toggle = (a: Appointment, patientId: string | null) => {
    setExpanded((prev) => ({ ...prev, [a.id]: !prev[a.id] }));
    if (!expanded[a.id] && patientId) fetchEnrichment(a.id, patientId);
  };

  const bookingUrl = useMemo(() => {
    if (!user || typeof window === "undefined") return "";
    return `${window.location.origin}/book/${user.id}`;
  }, [user]);

  const copyLink = async () => {
    await navigator.clipboard.writeText(bookingUrl);
    toast.success(t("link_copied"));
  };

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    load();
  };

  const remove = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("appointments").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success(t("deleted"));
    load();
  };

  const now = Date.now();
  const filtered = useMemo(() => {
    const indexed = items.map((a, i) => ({ a, patient: matched[i] }));
    if (tab === "upcoming")
      return indexed.filter(({ a }) => new Date(a.requested_at).getTime() >= now);
    if (tab === "past") return indexed.filter(({ a }) => new Date(a.requested_at).getTime() < now);
    return indexed;
  }, [items, matched, tab, now]);

  const datesWithAppointments = useMemo(() => items.map((a) => new Date(a.requested_at)), [items]);

  const dayItems = useMemo(() => {
    if (!selectedDate) return [];
    return items.filter(
      (a) => format(new Date(a.requested_at), "yyyy-MM-dd") === format(selectedDate, "yyyy-MM-dd"),
    );
  }, [items, selectedDate]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("appointments")}
        className="mb-0"
        actions={
          <Button
            onClick={copyLink}
            variant="outline"
            size="sm"
            data-tour="appointments-booking-link"
          >
            <Copy className="me-2 h-4 w-4" />
            {t("copy_booking_link")}
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Card className="p-3" data-tour="appointments-calendar">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            modifiers={{ booked: datesWithAppointments }}
            modifiersClassNames={{
              booked:
                "relative after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:rounded-full after:bg-primary",
            }}
            className="p-3 pointer-events-auto"
          />
          {selectedDate && (
            <div className="mt-3 border-t pt-3">
              <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                <CalendarIcon className="h-4 w-4" />
                {format(selectedDate, "PPP")}
              </p>
              {dayItems.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t("no_appointments")}</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {dayItems.map((a) => (
                    <li key={a.id} className="flex justify-between gap-2">
                      <span>
                        {format(new Date(a.requested_at), "HH:mm")} — {a.patient_name}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>

        <div>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList data-tour="appointments-tabs">
              <TabsTrigger value="upcoming">{t("upcoming")}</TabsTrigger>
              <TabsTrigger value="past">{t("past")}</TabsTrigger>
              <TabsTrigger value="all">{t("all")}</TabsTrigger>
            </TabsList>
            <TabsContent value={tab} className="mt-4 space-y-3">
              {loading ? (
                <LoadingState />
              ) : filtered.length === 0 ? (
                <Card className="p-8 text-center text-muted-foreground">
                  {t("no_appointments")}
                </Card>
              ) : (
                filtered.map(({ a, patient }) => {
                  const isOpen = !!expanded[a.id];
                  const enr = enrichments[a.id];
                  return (
                    <Card key={a.id} className="overflow-hidden">
                      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-base">{a.patient_name}</p>
                            <Badge className={cn("border-0", STATUS_VARIANTS[a.status])}>
                              {statusLabel(t, a.status)}
                            </Badge>
                            {!patient && (
                              <Badge variant="outline" className="text-xs">
                                {t("not_in_records")}
                              </Badge>
                            )}
                          </div>
                          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <CalendarIcon className="h-3.5 w-3.5" />
                            {format(new Date(a.requested_at), "PPP — HH:mm")}
                          </p>
                          <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Phone className="h-3.5 w-3.5" />
                              <a href={`tel:${a.patient_phone}`} className="hover:underline">
                                {a.patient_phone}
                              </a>
                            </span>
                            {a.patient_email && (
                              <span className="flex items-center gap-1">
                                <Mail className="h-3.5 w-3.5" />
                                {a.patient_email}
                              </span>
                            )}
                          </div>
                          {a.reason && <p className="text-sm pt-1">{a.reason}</p>}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {patient ? (
                            <>
                              <Button asChild size="sm" variant="outline">
                                <Link to="/patients/$id" params={{ id: patient.id }}>
                                  <FileText className="me-1 h-4 w-4" />
                                  {t("view_file")}
                                </Link>
                              </Button>
                              <Button asChild size="sm">
                                <Link to="/patients/$id" params={{ id: patient.id }}>
                                  <Pill className="me-1 h-4 w-4" />
                                  {t("new_prescription")}
                                </Link>
                              </Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={startingTc === a.id}
                                onClick={() => startTc(a.id)}
                              >
                                <Video className="me-1 h-4 w-4" />
                                {t("tc_single")}
                              </Button>
                            </>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="w-[200px] text-xs">
                                <PatientPicker
                                  doctorId={user?.id ?? ""}
                                  value={{ name: "" }}
                                  placeholder={t("link_to_patient")}
                                  allowFreeText={false}
                                  allowCreate={false}
                                  onChange={(v) => v.id && linkPatient(a.id, v.id, v)}
                                />
                              </div>
                              <Button asChild size="sm" variant="ghost" title={t("add_to_records")}>
                                <Link aria-label={t("link_to_patient")} to="/patients">
                                  <UserPlus className="h-4 w-4" />
                                </Link>
                              </Button>
                            </div>
                          )}
                          {patient && a.patient_id === patient.id && (
                            <Button
                              size="sm"
                              variant="ghost"
                              title={t("unlink_patient")}
                              onClick={() => unlinkPatient(a.id)}
                            >
                              <Unlink className="h-4 w-4" />
                            </Button>
                          )}
                          {a.status === "pending" && (
                            <>
                              <Button
                                aria-label={t("approve")}
                                size="sm"
                                variant="ghost"
                                onClick={() => updateStatus(a.id, "approved")}
                              >
                                <Check className="h-4 w-4 text-success" />
                              </Button>
                              <Button
                                aria-label={t("reject")}
                                size="sm"
                                variant="ghost"
                                onClick={() => updateStatus(a.id, "rejected")}
                              >
                                <X className="h-4 w-4 text-destructive" />
                              </Button>
                            </>
                          )}
                          {a.status === "approved" && (
                            <Button
                              aria-label={t("mark_completed")}
                              size="sm"
                              variant="ghost"
                              onClick={() => updateStatus(a.id, "completed")}
                            >
                              <CheckCheck className="h-4 w-4 text-info" />
                            </Button>
                          )}
                          <Button
                            aria-label={t("delete")}
                            size="sm"
                            variant="ghost"
                            onClick={() => remove(a.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>

                      {patient && (
                        <button
                          type="button"
                          onClick={() => toggle(a, patient.id)}
                          className="w-full border-t bg-muted/30 px-4 py-2 text-xs text-muted-foreground hover:bg-muted/50 flex items-center justify-center gap-1"
                        >
                          {isOpen ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                          {isOpen ? t("hide_summary") : t("show_summary")}
                        </button>
                      )}

                      {isOpen && patient && (
                        <div className="border-t p-4 grid gap-3 sm:grid-cols-2 text-sm bg-muted/10">
                          <div className="space-y-2">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase">
                              <Stethoscope className="h-3.5 w-3.5" /> {t("last_diagnosis")}
                            </p>
                            {enr ? (
                              enr.last_diagnosis ? (
                                <>
                                  <p>{enr.last_diagnosis}</p>
                                  {enr.last_visit_date && (
                                    <p className="text-xs text-muted-foreground">
                                      {format(new Date(enr.last_visit_date), "PPP")}
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="text-muted-foreground italic">{t("no_visits")}</p>
                              )
                            ) : (
                              <LoadingState />
                            )}
                          </div>
                          <div className="space-y-2">
                            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase">
                              <FlaskConical className="h-3.5 w-3.5" /> {t("lab_results")}
                            </p>
                            {enr ? (
                              <p>
                                {enr.lab_count} {t("results")} · {enr.rx_count} {t("prescriptions")}
                              </p>
                            ) : (
                              <LoadingState />
                            )}
                          </div>
                          <div className="sm:col-span-2 space-y-2">
                            <p className="text-xs font-medium text-muted-foreground uppercase">
                              {t("past_conditions")}
                            </p>
                            {enr ? (
                              enr.history.length ? (
                                <ul className="space-y-1 text-xs">
                                  {enr.history.map((h, i) => (
                                    <li key={i} className="flex gap-2">
                                      <Badge variant="secondary" className="shrink-0 text-[10px]">
                                        {t(h.type as never) || h.type}
                                      </Badge>
                                      <span>{h.description}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-muted-foreground italic text-xs">
                                  {t("no_history")}
                                </p>
                              )
                            ) : (
                              <LoadingState className="py-4" />
                            )}
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
