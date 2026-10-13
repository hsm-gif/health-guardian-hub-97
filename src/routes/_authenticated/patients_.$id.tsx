import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowRight, Edit, Trash2, Phone, MapPin, Droplet, AlertCircle, Stethoscope, Pill, FileJson } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { exportPatientFhir } from "@/lib/fhir.functions";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { calcAge, formatDate } from "@/lib/format";
import { PatientFormDialog } from "@/components/patients/PatientFormDialog";
import { HistoryTab } from "@/components/patients/HistoryTab";
import { VisitsTab } from "@/components/patients/VisitsTab";
import { PrescriptionsTab } from "@/components/patients/PrescriptionsTab";
import { FilesTab } from "@/components/patients/FilesTab";
import { ScribeTab } from "@/components/patients/ScribeTab";
import { CodingTab } from "@/components/patients/CodingTab";
import { DicomTab } from "@/components/patients/DicomTab";
import { LoadingState } from "@/components/common/PageStates";

type SearchParams = { action?: "visit" | "prescription" };

export const Route = createFileRoute("/_authenticated/patients_/$id")({
  validateSearch: (search: Record<string, unknown>): SearchParams => {
    const a = search.action;
    return { action: a === "visit" || a === "prescription" ? a : undefined };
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
  const [tab, setTab] = useState<string>(
    search.action === "prescription" ? "prescriptions" : search.action === "visit" ? "visits" : "visits"
  );

  const { data: patient, isLoading } = useQuery({
    queryKey: ["patient", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("patients")
        .select("*")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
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
      <Button asChild variant="ghost" size="sm">
        <Link to="/patients">
          <ArrowRight className="h-4 w-4" />
          {t("back")}
        </Link>
      </Button>

      <Card className="p-5">
        <div className="flex items-start gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground text-xl font-bold">
            {patient.full_name[0]}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold">{patient.full_name}</h1>
            <div className="mt-1 flex flex-wrap gap-2 text-sm text-muted-foreground">
              {patient.gender && <span>{t(patient.gender as "male" | "female")}</span>}
              {patient.date_of_birth && (
                <span>· {calcAge(patient.date_of_birth)} {t("age")}</span>
              )}
              {patient.date_of_birth && (
                <span>· {formatDate(patient.date_of_birth, lang)}</span>
              )}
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
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" onClick={() => setEditOpen(true)}>
              <Edit className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={handleDelete}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
          <Button
            size="sm"
            onClick={() => {
              setTab("visits");
              navigate({ to: "/patients/$id", params: { id }, search: { action: "visit" }, replace: true });
            }}
          >
            <Stethoscope className="h-4 w-4" /> {t("add_visit")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setTab("prescriptions");
              navigate({ to: "/patients/$id", params: { id }, search: { action: "prescription" }, replace: true });
            }}
          >
            <Pill className="h-4 w-4" /> {t("new_prescription")}
          </Button>
          <ExportFhirButton patientId={id} />
        </div>
      </Card>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="visits">{t("visits")}</TabsTrigger>
          <TabsTrigger value="prescriptions">{t("prescriptions")}</TabsTrigger>
          <TabsTrigger value="coding">Codage</TabsTrigger>
          <TabsTrigger value="imaging">Imagerie</TabsTrigger>
          <TabsTrigger value="scribe">Scribe IA</TabsTrigger>
          <TabsTrigger value="history">{t("history")}</TabsTrigger>
          <TabsTrigger value="files">{t("files")}</TabsTrigger>
        </TabsList>
        <TabsContent value="visits">
          <VisitsTab patientId={patient.id} doctorId={user!.id} autoOpen={search.action === "visit"} />
        </TabsContent>
        <TabsContent value="prescriptions">
          <PrescriptionsTab patient={patient} doctorId={user!.id} autoOpen={search.action === "prescription"} />
        </TabsContent>
        <TabsContent value="coding">
          <CodingTab patientId={patient.id} />
        </TabsContent>
        <TabsContent value="imaging">
          <DicomTab patientId={patient.id} doctorId={user!.id} />
        </TabsContent>
        <TabsContent value="scribe">
          <ScribeTab patientId={patient.id} doctorId={user!.id} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab patientId={patient.id} doctorId={user!.id} />
        </TabsContent>
        <TabsContent value="files">
          <FilesTab patientId={patient.id} doctorId={user!.id} />
        </TabsContent>
      </Tabs>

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
      toast.success("Bundle FHIR téléchargé");
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    } finally {
      setLoading(false);
    }
  };
  return (
    <Button size="sm" variant="outline" onClick={handle} disabled={loading}>
      <FileJson className="h-4 w-4" /> Exporter FHIR
    </Button>
  );
}
