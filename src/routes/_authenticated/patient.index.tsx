import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { format } from "date-fns";
import { toast } from "sonner";
import {
  CalendarDays,
  Pill,
  FlaskConical,
  Stethoscope,
  Download,
  XCircle,
  CalendarPlus,
  User as UserIcon,
  Ambulance,
  Home,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { listDoctorsPublic, linkMyPatientRecords } from "@/lib/patient-account.functions";
import { ServiceRequestSection } from "@/components/patients/ServiceRequestSection";
import { ClinicMap } from "@/components/ClinicMap";
import { haversineKm } from "@/lib/distance";
import { MapPin, ChevronDown, ChevronUp } from "lucide-react";
import jsPDF from "jspdf";

const PORTAL_TABS = [
  "appointments",
  "book",
  "services",
  "visits",
  "prescriptions",
  "lab",
  "files",
  "info",
] as const;
type PortalTab = (typeof PORTAL_TABS)[number];

export const Route = createFileRoute("/_authenticated/patient/")({
  // ?tab= deep-links a section of the portal (used by the app navigation).
  validateSearch: (search: Record<string, unknown>): { tab?: PortalTab } => {
    const tab = search.tab;
    return typeof tab === "string" && (PORTAL_TABS as readonly string[]).includes(tab)
      ? { tab: tab as PortalTab }
      : {};
  },
  component: PatientPortalPage,
});

const TIME_SLOTS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00",
];

function PatientPortalPage() {
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  const { t, lang, dir } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const listDoctors = useServerFn(listDoctorsPublic);
  const linkRecords = useServerFn(linkMyPatientRecords);

  // Auto-link any patient records / appointments created by the doctor
  // after the patient signed up (matched by phone).
  useEffect(() => {
    if (!user) return;
    linkRecords()
      .then((res) => {
        if ((res?.linkedPatients ?? 0) + (res?.linkedAppointments ?? 0) > 0) {
          qc.invalidateQueries({ queryKey: ["patient-self"] });
          qc.invalidateQueries({ queryKey: ["patient-appointments"] });
          qc.invalidateQueries({ queryKey: ["patient-visits"] });
          qc.invalidateQueries({ queryKey: ["patient-prescriptions"] });
          qc.invalidateQueries({ queryKey: ["patient-files"] });
        }
      })
      .catch(() => {
        /* non-blocking */
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Patient record (linked by phone)
  const { data: patient } = useQuery({
    queryKey: ["patient-self", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("patients")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      return data;
    },
    enabled: !!user,
  });

  const patientId = patient?.id;

  const { data: appointments = [] } = useQuery({
    queryKey: ["patient-appointments", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("appointments")
        .select("*")
        .eq("patient_id", patientId)
        .order("requested_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  const { data: visits = [] } = useQuery({
    queryKey: ["patient-visits", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("visits")
        .select("*")
        .eq("patient_id", patientId)
        .order("visit_date", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  const { data: prescriptions = [] } = useQuery({
    queryKey: ["patient-prescriptions", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("prescriptions")
        .select("*, visits(visit_date)")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  const { data: files = [] } = useQuery({
    queryKey: ["patient-files", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("medical_files")
        .select("*")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  const { data: labSamples = [] } = useQuery({
    queryKey: ["patient-lab-samples", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("lab_samples")
        .select("*")
        .eq("patient_id", patientId)
        .order("collected_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  const [selectedSample, setSelectedSample] = useState<any | null>(null);

  const downloadSampleReport = (s: any) => {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const m = 15;
    let y = m;
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Rapport de Prélèvement / تقرير العينة", m, y);
    y += 10;
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    const rows: [string, string][] = [
      [t("sample_code"), s.sample_code ?? "—"],
      [t("patient_name"), s.patient_name ?? patient?.full_name ?? "—"],
      [t("test_type"), s.test_type ?? "—"],
      [t("tube_color"), s.tube_color ?? "—"],
      [t("urgency"), s.urgency ?? "—"],
      ["Status", s.status ?? "—"],
      [
        t("collected") + " (date)",
        s.collected_at
          ? new Date(s.collected_at).toLocaleString("fr-FR")
          : "—",
      ],
    ];
    for (const [k, v] of rows) {
      doc.setFont("helvetica", "bold");
      doc.text(`${k} :`, m, y);
      doc.setFont("helvetica", "normal");
      doc.text(String(v), m + 55, y);
      y += 7;
    }
    if (s.notes) {
      y += 4;
      doc.setFont("helvetica", "bold");
      doc.text("Notes :", m, y);
      y += 6;
      doc.setFont("helvetica", "normal");
      const lines = doc.splitTextToSize(s.notes, 180);
      doc.text(lines, m, y);
    }
    const blob = doc.output("blob");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${s.sample_code || "sample"}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { data: doctorsData } = useQuery({
    queryKey: ["public-doctors"],
    queryFn: () => listDoctors(),
  });
  const doctors = doctorsData?.doctors ?? [];

  const { data: diseases = [] } = useQuery({
    queryKey: ["diseases-active"],
    queryFn: async () => {
      const { data } = await supabase
        .from("diseases")
        .select("id, name_ar, name_fr")
        .eq("active", true)
        .order("sort_order");
      return data ?? [];
    },
  });

  // Booking form
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState<Date | undefined>();
  const [time, setTime] = useState("");
  const [reason, setReason] = useState("");
  const [diseaseId, setDiseaseId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctorId || !date || !time || !patient) {
      toast.error(t("error"));
      return;
    }
    setSubmitting(true);
    const [h, m] = time.split(":").map(Number);
    const requested = new Date(date);
    requested.setHours(h, m, 0, 0);
    const { error } = await supabase.from("appointments").insert({
      doctor_id: doctorId,
      patient_id: patient.id,
      patient_name: patient.full_name,
      patient_phone: patient.phone ?? "",
      patient_email: user?.email ?? null,
      reason: reason.trim() || null,
      disease_id: diseaseId || null,
      requested_at: requested.toISOString(),
      status: "pending",
    });
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("request_sent"));
    setDate(undefined);
    setTime("");
    setReason("");
    setDiseaseId("");
    qc.invalidateQueries({ queryKey: ["patient-appointments"] });
  };

  const cancelAppt = async (id: string) => {
    const { error } = await supabase
      .from("appointments")
      .update({ status: "cancelled" })
      .eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("saved"));
    qc.invalidateQueries({ queryKey: ["patient-appointments"] });
  };

  const downloadFile = async (storagePath: string, fileName: string) => {
    const { data, error } = await supabase.storage
      .from("medical-files")
      .download(storagePath);
    if (error || !data) {
      toast.error(t("error"));
      return;
    }
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!patient) {
    return (
      <div className="space-y-6" dir={dir}>
        <div>
          <h1 className="text-2xl font-bold">{t("patient_portal")}</h1>
          <p className="text-muted-foreground">
            {t("welcome")}, {user?.user_metadata?.full_name || user?.email}
          </p>
        </div>
        <Card className="p-6">
          <p className="mb-4 text-sm">{t("no_linked_record")}</p>
          <BookSection
            doctors={doctors}
            doctorId={doctorId}
            setDoctorId={setDoctorId}
            date={date}
            setDate={setDate}
            time={time}
            setTime={setTime}
            reason={reason}
            setReason={setReason}
            submitting={submitting}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!doctorId || !date || !time) {
                toast.error(t("error"));
                return;
              }
              setSubmitting(true);
              const [h, m] = time.split(":").map(Number);
              const requested = new Date(date);
              requested.setHours(h, m, 0, 0);
              const { error } = await supabase.from("appointments").insert({
                doctor_id: doctorId,
                patient_name:
                  user?.user_metadata?.full_name || user?.email || "",
                patient_phone: user?.user_metadata?.phone ?? "",
                patient_email: user?.email ?? null,
                reason: reason.trim() || null,
                requested_at: requested.toISOString(),
                status: "pending",
              });
              setSubmitting(false);
              if (error) {
                toast.error(error.message);
                return;
              }
              toast.success(t("request_sent"));
              setDate(undefined);
              setTime("");
              setReason("");
            }}
            t={t}
            lang={lang}
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir={dir}>
      <div>
        <h1 className="text-2xl font-bold">{t("patient_portal")}</h1>
        <p className="text-muted-foreground">
          {t("welcome")}, {patient.full_name}
        </p>
      </div>

      <Tabs
        value={tab ?? "appointments"}
        onValueChange={(v) =>
          navigate({
            to: "/patient",
            search: v === "appointments" ? {} : { tab: v as PortalTab },
            replace: true,
          })
        }
      >
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="appointments"><CalendarDays className="h-4 w-4" /> {t("my_appointments")}</TabsTrigger>
          <TabsTrigger value="book"><CalendarPlus className="h-4 w-4" /> {t("book_with_doctor")}</TabsTrigger>
          <TabsTrigger value="services"><Ambulance className="h-4 w-4" /> {t("services")}</TabsTrigger>
          <TabsTrigger value="visits"><Stethoscope className="h-4 w-4" /> {t("my_visits")}</TabsTrigger>
          <TabsTrigger value="prescriptions"><Pill className="h-4 w-4" /> {t("my_prescriptions")}</TabsTrigger>
          <TabsTrigger value="lab"><FlaskConical className="h-4 w-4" /> {t("my_lab_samples")}</TabsTrigger>
          <TabsTrigger value="files"><Download className="h-4 w-4" /> {t("documents")}</TabsTrigger>
          <TabsTrigger value="info"><UserIcon className="h-4 w-4" /> {t("my_info")}</TabsTrigger>
        </TabsList>

        <TabsContent value="info">
          <Card className="grid gap-3 p-6 sm:grid-cols-2">
            <Field label={t("full_name")} value={patient.full_name} />
            <Field label={t("phone")} value={patient.phone ?? "—"} />
            <Field label={t("date_of_birth")} value={patient.date_of_birth ?? "—"} />
            <Field label={t("gender")} value={patient.gender ? t(patient.gender as any) : "—"} />
            <Field label={t("blood_type")} value={patient.blood_type ?? "—"} />
            <Field label={t("allergies")} value={patient.allergies ?? "—"} />
            <Field label={t("address")} value={patient.address ?? "—"} className="sm:col-span-2" />
          </Card>
        </TabsContent>

        <TabsContent value="book">
          <Card className="p-6">
            <BookSection
              doctors={doctors}
              doctorId={doctorId}
              setDoctorId={setDoctorId}
              date={date}
              setDate={setDate}
              time={time}
              setTime={setTime}
              reason={reason}
              setReason={setReason}
              diseaseId={diseaseId}
              setDiseaseId={setDiseaseId}
              diseases={diseases}
              submitting={submitting}
              onSubmit={submitBooking}
              t={t}
              lang={lang}
            />
          </Card>
        </TabsContent>

        <TabsContent value="services">
          <ServiceRequestSection
            doctors={doctors}
            diseases={diseases}
            patient={patient}
            user={user}
          />
        </TabsContent>

        <TabsContent value="appointments">
          {appointments.length === 0 ? (
            <Card className="p-6 text-center text-muted-foreground">{t("no_appointments")}</Card>
          ) : (
            <div className="grid gap-3">
              {appointments.map((a: any) => (
                <AppointmentCard
                  key={a.id}
                  appointment={a}
                  doctor={doctors.find((d: any) => d.id === a.doctor_id)}
                  onCancel={() => cancelAppt(a.id)}
                  t={t}
                  lang={lang}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="visits">
          {visits.length === 0 ? (
            <Card className="p-6 text-center text-muted-foreground">{t("no_visits")}</Card>
          ) : (
            <div className="grid gap-3">
              {visits.map((v: any) => (
                <Card key={v.id} className="p-4">
                  <p className="text-sm text-muted-foreground">{formatDate(v.visit_date, lang)}</p>
                  {v.diagnosis && <p className="font-medium">{t("diagnosis")}: {v.diagnosis}</p>}
                  {v.symptoms && <p className="text-sm">{t("symptoms")}: {v.symptoms}</p>}
                  {v.notes && <p className="text-sm text-muted-foreground">{v.notes}</p>}
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="prescriptions">
          {prescriptions.length === 0 ? (
            <Card className="p-6 text-center text-muted-foreground">{t("no_prescriptions")}</Card>
          ) : (
            <div className="grid gap-3">
              {prescriptions.map((p: any) => (
                <Card key={p.id} className="p-4">
                  <p className="font-semibold">{p.medication}</p>
                  <p className="text-sm text-muted-foreground">
                    {[p.dosage, p.frequency, p.duration].filter(Boolean).join(" · ")}
                  </p>
                  {p.notes && <p className="text-sm">{p.notes}</p>}
                  {p.visits?.visit_date && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(p.visits.visit_date, lang)}
                    </p>
                  )}
                </Card>
              ))}
              <p className="text-center text-xs text-muted-foreground">
                {t("no_print_for_patient")}
              </p>
            </div>
          )}
        </TabsContent>

        <TabsContent value="lab">
          {labSamples.length === 0 ? (
            <Card className="p-6 text-center text-muted-foreground">{t("no_lab_samples")}</Card>
          ) : (
            <div className="grid gap-3">
              {labSamples.map((s: any) => {
                const statusKey = `status_${s.status}` as any;
                const statusLabel = t(statusKey) === statusKey ? s.status : t(statusKey);
                return (
                  <Card key={s.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{s.test_type}</p>
                          <Badge variant="outline">{s.sample_code}</Badge>
                          <Badge
                            variant={
                              s.status === "completed"
                                ? "default"
                                : s.status === "rejected"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {statusLabel}
                          </Badge>
                          {s.urgency === "urgent" && (
                            <Badge variant="destructive">{t("urgent")}</Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDate(s.collected_at, lang)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedSample(s)}
                        >
                          {t("view_details")}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => downloadSampleReport(s)}
                        >
                          <Download className="h-4 w-4" /> {t("download_report")}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          <Dialog
            open={!!selectedSample}
            onOpenChange={(o) => !o && setSelectedSample(null)}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("sample_details")}</DialogTitle>
              </DialogHeader>
              {selectedSample && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("sample_code")} value={selectedSample.sample_code} />
                  <Field label={t("test_type")} value={selectedSample.test_type} />
                  <Field label={t("tube_color")} value={selectedSample.tube_color ?? "—"} />
                  <Field label={t("urgency")} value={t((selectedSample.urgency ?? "normal") as any)} />
                  <Field
                    label="Status"
                    value={
                      t(`status_${selectedSample.status}` as any) ===
                      `status_${selectedSample.status}`
                        ? selectedSample.status
                        : t(`status_${selectedSample.status}` as any)
                    }
                  />
                  <Field
                    label={t("collected")}
                    value={formatDate(selectedSample.collected_at, lang)}
                  />
                  {selectedSample.notes && (
                    <div className="sm:col-span-2">
                      <Label className="text-xs text-muted-foreground">{t("notes")}</Label>
                      <p className="font-medium whitespace-pre-wrap">{selectedSample.notes}</p>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <Button
                      className="w-full"
                      onClick={() => downloadSampleReport(selectedSample)}
                    >
                      <Download className="h-4 w-4" /> {t("download_report")}
                    </Button>
                  </div>
                </div>
              )}
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="files">
          {files.length === 0 ? (
            <Card className="p-6 text-center text-muted-foreground">{t("no_files")}</Card>
          ) : (
            <div className="grid gap-3">
              {files.map((f: any) => (
                <Card key={f.id} className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-medium">{f.file_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {f.category ?? ""} · {formatDate(f.created_at, lang)}
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => downloadFile(f.storage_path, f.file_name)}>
                    <Download className="h-4 w-4" /> {t("download")}
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Field({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <p className="font-medium">{value}</p>
    </div>
  );
}

function BookSection(props: {
  doctors: any[];
  doctorId: string;
  setDoctorId: (v: string) => void;
  date: Date | undefined;
  setDate: (d: Date | undefined) => void;
  time: string;
  setTime: (v: string) => void;
  reason: string;
  setReason: (v: string) => void;
  diseaseId?: string;
  setDiseaseId?: (v: string) => void;
  diseases?: any[];
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  t: (k: any) => string;
  lang: string;
}) {
  const { doctors, doctorId, setDoctorId, date, setDate, time, setTime, reason, setReason, diseaseId, setDiseaseId, diseases, submitting, onSubmit, t, lang } = props;

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm flex items-start gap-2">
        <Home className="h-4 w-4 mt-0.5 text-primary shrink-0" />
        <div>
          {lang === "ar"
            ? "هذا الحجز للزيارة في العيادة. لطلب فحص منزلي، نقل، أو أخذ عينات، استخدم تبويب «الخدمات»."
            : "Cette réservation est pour une visite en cabinet. Pour une consultation à domicile, un transport ou un prélèvement, utilisez l'onglet « Services »."}
        </div>
      </div>

      <div>
        <Label>{t("choose_doctor")}</Label>
        <Select value={doctorId} onValueChange={setDoctorId}>
          <SelectTrigger>
            <SelectValue placeholder={t("choose_doctor")} />
          </SelectTrigger>
          <SelectContent>
            {doctors.length === 0 && (
              <div className="px-2 py-1 text-sm text-muted-foreground">{t("no_doctors")}</div>
            )}
            {doctors.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                {d.full_name || d.id}
                {d.specialty ? ` — ${d.specialty}` : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {diseases && setDiseaseId && (
        <div>
          <Label>{t("disease")} <span className="text-xs text-muted-foreground">({t("optional")})</span></Label>
          <Select value={diseaseId} onValueChange={setDiseaseId}>
            <SelectTrigger>
              <SelectValue placeholder={t("choose_disease")} />
            </SelectTrigger>
            <SelectContent>
              {diseases.map((d: any) => (
                <SelectItem key={d.id} value={d.id}>
                  {lang === "ar" ? d.name_ar : d.name_fr}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>{t("pick_date")}</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "w-full justify-start font-normal",
                  !date && "text-muted-foreground",
                )}
              >
                <CalendarDays className="h-4 w-4" />
                {date ? format(date, "PPP") : t("pick_date")}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0">
              <Calendar mode="single" selected={date} onSelect={setDate} disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))} />
            </PopoverContent>
          </Popover>
        </div>
        <div>
          <Label>{t("pick_time")}</Label>
          <Select value={time} onValueChange={setTime}>
            <SelectTrigger>
              <SelectValue placeholder={t("pick_time")} />
            </SelectTrigger>
            <SelectContent>
              {TIME_SLOTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <Label>{t("reason")} <span className="text-xs text-muted-foreground">({t("optional")})</span></Label>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
      </div>

      <Button type="submit" disabled={submitting}>
        {t("submit_request")}
      </Button>
    </form>
  );
}

function AppointmentCard({
  appointment,
  doctor,
  onCancel,
  t,
  lang,
}: {
  appointment: any;
  doctor: any;
  onCancel: () => void;
  t: (k: any) => string;
  lang: any;
}) {
  const [open, setOpen] = useState(false);
  const patientLoc =
    appointment.patient_lat != null && appointment.patient_lng != null
      ? { lat: appointment.patient_lat, lng: appointment.patient_lng }
      : null;
  const clinicLoc =
    doctor?.clinic_lat != null && doctor?.clinic_lng != null
      ? { lat: doctor.clinic_lat, lng: doctor.clinic_lng }
      : null;
  const distance =
    patientLoc && clinicLoc ? haversineKm(patientLoc, clinicLoc) : null;
  const hasMap = !!(patientLoc || clinicLoc);

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {formatDate(appointment.requested_at, lang)} ·{" "}
            {format(new Date(appointment.requested_at), "HH:mm")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t(`status_${appointment.status}` as any)}
            {appointment.service_type &&
              ` · ${t(`service_${appointment.service_type}` as any)}`}
          </p>
          {doctor?.full_name && (
            <p className="text-sm">{doctor.full_name}</p>
          )}
          {appointment.reason && (
            <p className="text-sm">{appointment.reason}</p>
          )}
          {appointment.patient_address && (
            <p className="text-xs text-muted-foreground">
              <MapPin className="me-1 inline h-3 w-3" />
              {appointment.patient_address}
            </p>
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
          {appointment.status === "pending" && (
            <Button variant="outline" size="sm" onClick={onCancel}>
              <XCircle className="h-4 w-4" /> {t("cancel_appointment")}
            </Button>
          )}
          {hasMap && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
              {t("show_on_map")}
            </Button>
          )}
        </div>
      </div>

      {open && hasMap && (
        <div className="mt-3 space-y-2">
          <ClinicMap
            value={patientLoc}
            interactive={false}
            showRouteToFirstMarker={!!(patientLoc && clinicLoc)}
            markers={
              clinicLoc
                ? [
                    {
                      id: "clinic",
                      lat: clinicLoc.lat,
                      lng: clinicLoc.lng,
                      label:
                        doctor?.clinic_name ||
                        doctor?.full_name ||
                        t("clinic_location"),
                    },
                  ]
                : []
            }
            defaultCenter={clinicLoc ?? undefined}
            height={260}
          />
          {distance != null && (
            <p className="text-xs text-muted-foreground">
              {t("distance")}: {distance.toFixed(1)} {t("km")}
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
