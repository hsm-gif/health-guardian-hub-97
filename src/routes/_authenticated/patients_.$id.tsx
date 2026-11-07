import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ArrowRight,
  Edit,
  Trash2,
  Phone,
  MapPin,
  Droplet,
  AlertCircle,
  Stethoscope,
  Pill,
  FileJson,
  Share2,
  Eye,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { exportPatientFhir } from "@/lib/fhir.functions";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { calcAge, formatDate } from "@/lib/format";
import { PatientFormDialog } from "@/components/patients/PatientFormDialog";
import { HistoryTab } from "@/components/patients/HistoryTab";
import { PatientTimeline } from "@/components/patients/PatientTimeline";
import { VisitsTab } from "@/components/patients/VisitsTab";
import { PrescriptionsTab } from "@/components/patients/PrescriptionsTab";
import { FilesTab } from "@/components/patients/FilesTab";
import { ScribeTab } from "@/components/patients/ScribeTab";
import { CodingTab } from "@/components/patients/CodingTab";
import { DicomTab } from "@/components/patients/DicomTab";
import { RecordShareDialog } from "@/components/patients/RecordShareDialog";
import { VaccinationsTab } from "@/components/patients/VaccinationsTab";

import { LoadingState } from "@/components/common/PageStates";

type SearchParams = { action?: "visit" | "prescription"; tab?: "vaccinations" };

export const Route = createFileRoute("/_authenticated/patients_/$id")({
  validateSearch: (search: Record<string, unknown>): SearchParams => {
    const a = search.action;
    return {
      action: a === "visit" || a === "prescription" ? a : undefined,
      // Link of the vaccination reminders.
      tab: search.tab === "vaccinations" ? "vaccinations" : undefined,
    };
  },
  component: PatientDetail,
});

function PatientDetail() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [tab, setTab] = useState<string>(
    search.action === "prescription"
      ? "prescriptions"
      : search.action === "visit"
        ? "visits"
        : (search.tab ?? "visits"),
  );

  const { data: patient, isLoading } = useQuery({
    queryKey: ["patient", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("patients").select("*").eq("id", id).single();
      if (error) throw error;
      return data;
    },
  });

  // Secret médical: a record shared by another doctor is read only.
  const isOwner = !!patient && patient.doctor_id === user?.id;
  const { data: share } = useQuery({
    queryKey: ["my-record-share", id],
    enabled: !!patient && !isOwner,
    queryFn: async () => {
      const { data } = await supabase
        .from("patient_record_shares")
        .select("granted_by, expires_at")
        .eq("patient_id", id)
        .eq("shared_with", user!.id)
        .is("revoked_at", null)
        .maybeSingle();
      if (!data) return null;
      const { data: by } = await supabase
        .from("public_profiles")
        .select("full_name")
        .eq("id", data.granted_by)
        .maybeSingle();
      return { ...data, by: by?.full_name ?? "—" };
    },
  });

  const handleDelete = async () => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("patients").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("deleted"));
    navigate({ to: "/patients" });
  };

  if (isLoading) return <LoadingState rows={4} />;
  if (!patient) return null;

  return (
    <div className="space-y-4">
      {!isOwner && (
        <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-sm">
          <Eye className="h-4 w-4 shrink-0 text-primary" />
          <span>
            {fmt(t("shared_banner"), { name: share?.by ?? "—" })}
            {share?.expires_at && (
              <> · {fmt(t("share_until"), { date: formatDate(share.expires_at, lang) })}</>
            )}
          </span>
        </div>
      )}
      <Button asChild variant="ghost" size="sm">
        <Link to={isOwner ? "/patients" : "/patients/shared"}>
          <ArrowRight className="h-4 w-4" />
          {t("back")}
        </Link>
      </Button>

      <Card className="p-5" data-tour="patient-header">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xl font-bold">
            {patient.full_name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold">{patient.full_name}</h1>
            <div className="mt-1 flex flex-wrap gap-2 text-sm text-muted-foreground">
              {patient.gender && <span>{t(patient.gender as "male" | "female")}</span>}
              {patient.date_of_birth && (
                <span>
                  · {calcAge(patient.date_of_birth)} {t("age")}
                </span>
              )}
              {patient.date_of_birth && <span>· {formatDate(patient.date_of_birth, lang)}</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-sm">
              {patient.phone && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5" /> {patient.phone}
                </span>
              )}
              {patient.address && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" /> {patient.address}
                </span>
              )}
              {patient.blood_type && (
                <Badge variant="secondary">
                  <Droplet className="h-3 w-3" /> {patient.blood_type}
                </Badge>
              )}
            </div>
            {patient.allergies && (
              <div className="mt-2 flex items-start gap-2 rounded-md bg-warning/10 p-2 text-sm">
                <AlertCircle className="h-4 w-4 text-warning mt-0.5 shrink-0" />
                <span>{patient.allergies}</span>
              </div>
            )}
          </div>
          {isOwner && (
            <div className="flex gap-1">
              <Button
                aria-label={t("edit")}
                variant="ghost"
                size="icon"
                onClick={() => setEditOpen(true)}
              >
                <Edit className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" onClick={handleDelete} aria-label={t("delete")}>
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          )}
        </div>
        {isOwner && (
          <div className="mt-4 flex flex-wrap gap-2 border-t pt-3" data-tour="patient-actions">
            <Button
              size="sm"
              onClick={() => {
                setTab("visits");
                navigate({
                  to: "/patients/$id",
                  params: { id },
                  search: { action: "visit" },
                  replace: true,
                });
              }}
            >
              <Stethoscope className="h-4 w-4" /> {t("add_visit")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setTab("prescriptions");
                navigate({
                  to: "/patients/$id",
                  params: { id },
                  search: { action: "prescription" },
                  replace: true,
                });
              }}
            >
              <Pill className="h-4 w-4" /> {t("new_prescription")}
            </Button>
            <ExportFhirButton patientId={id} />
            <Button size="sm" variant="outline" onClick={() => setShareOpen(true)}>
              <Share2 className="h-4 w-4" /> {t("share_button")}
            </Button>
          </div>
        )}
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList
          className={`grid w-full ${isOwner ? "grid-cols-9" : "grid-cols-7"}`}
          data-tour="patient-tabs"
        >
          <TabsTrigger value="timeline">{t("tl_tab")}</TabsTrigger>
          <TabsTrigger value="visits">{t("visits")}</TabsTrigger>
          <TabsTrigger value="prescriptions">{t("prescriptions")}</TabsTrigger>
          <TabsTrigger value="vaccinations">{t("vac_tab")}</TabsTrigger>
          {isOwner && <TabsTrigger value="coding">{t("record_coding")}</TabsTrigger>}
          <TabsTrigger value="imaging">{t("rooms_type_imaging")}</TabsTrigger>
          {isOwner && <TabsTrigger value="scribe">{t("record_scribe")}</TabsTrigger>}
          <TabsTrigger value="history">{t("history")}</TabsTrigger>
          <TabsTrigger value="files">{t("files")}</TabsTrigger>
        </TabsList>
        <TabsContent value="timeline">
          <PatientTimeline patientId={patient.id} onOpenTab={setTab} />
        </TabsContent>
        <TabsContent value="visits">
          <VisitsTab
            patientId={patient.id}
            doctorId={user!.id}
            autoOpen={isOwner && search.action === "visit"}
            readOnly={!isOwner}
          />
        </TabsContent>
        <TabsContent value="prescriptions">
          <PrescriptionsTab
            patient={patient}
            doctorId={user!.id}
            autoOpen={isOwner && search.action === "prescription"}
            readOnly={!isOwner}
          />
        </TabsContent>
        <TabsContent value="vaccinations">
          <VaccinationsTab
            patientId={patient.id}
            birthDate={patient.date_of_birth}
            readOnly={!isOwner}
          />
        </TabsContent>
        {isOwner && (
          <TabsContent value="coding">
            <CodingTab patientId={patient.id} />
          </TabsContent>
        )}
        <TabsContent value="imaging">
          <DicomTab patientId={patient.id} doctorId={user!.id} readOnly={!isOwner} />
        </TabsContent>
        {isOwner && (
          <TabsContent value="scribe">
            <ScribeTab patientId={patient.id} doctorId={user!.id} />
          </TabsContent>
        )}
        <TabsContent value="history">
          <HistoryTab patientId={patient.id} doctorId={user!.id} readOnly={!isOwner} />
        </TabsContent>
        <TabsContent value="files">
          <FilesTab patientId={patient.id} doctorId={user!.id} readOnly={!isOwner} />
        </TabsContent>
      </Tabs>

      {isOwner && (
        <RecordShareDialog patientId={patient.id} open={shareOpen} onOpenChange={setShareOpen} />
      )}
      <PatientFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        doctorId={user!.id}
        patient={patient}
        onSaved={() => qc.invalidateQueries({ queryKey: ["patient", id] })}
      />
    </div>
  );
}

function ExportFhirButton({ patientId }: { patientId: string }) {
  const { t } = useI18n();
  const exportFn = useServerFn(exportPatientFhir);
  const [loading, setLoading] = useState(false);
  const handle = async () => {
    setLoading(true);
    try {
      const { bundle } = await exportFn({ data: { patientId } });
      const blob = new Blob([JSON.stringify(bundle, null, 2)], {
        type: "application/fhir+json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `patient-${patientId}.fhir.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(t("fhir_downloaded"));
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    } finally {
      setLoading(false);
    }
  };
  return (
    <Button size="sm" variant="outline" onClick={handle} disabled={loading}>
      <FileJson className="h-4 w-4" /> {t("fhir_export")}
    </Button>
  );
}
