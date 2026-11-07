import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, FlaskConical, FileText, Download } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/patient/results")({
  head: () => ({
    meta: [
      { title: "Mes résultats" },
      { name: "description", content: "Vos résultats d'analyses et documents médicaux." },
    ],
  }),
  component: PatientResultsPage,
});

function PatientResultsPage() {
  const { t } = useI18n();
  const { user } = useAuth();

  const { data: patient } = useQuery({
    queryKey: ["patient-self", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("patients")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      return data;
    },
    enabled: !!user,
  });
  const patientId = patient?.id;

  const { data: samples = [] } = useQuery({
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

  const empty = samples.length === 0 && files.length === 0;

  return (
    <div className="container mx-auto max-w-3xl p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon">
          <Link to="/patient" aria-label={t("nav_back")}>
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold">{t("pt_results_title")}</h1>
      </div>

      {empty && <p className="text-center text-muted-foreground py-16">{t("pt_no_results")}</p>}

      {samples.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t("pt_analyses")}</h2>
          {samples.map((s) => (
            <Card key={s.id} className="p-3 flex items-center gap-3">
              <FlaskConical className="h-5 w-5 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">
                  {s.test_type || s.sample_code || t("pt_sample_fallback")}
                </div>
                <div className="text-xs text-muted-foreground">
                  {s.collected_at ? formatDate(s.collected_at) : "—"}
                </div>
              </div>
              <Badge variant={s.status === "validated" ? "default" : "secondary"}>
                {statusLabel(t, s.status)}
              </Badge>
            </Card>
          ))}
        </section>
      )}

      {files.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t("common_documents")}</h2>
          {files.map((f) => (
            <Card key={f.id} className="p-3 flex items-center gap-3">
              <FileText className="h-5 w-5 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{f.file_name}</div>
                <div className="text-xs text-muted-foreground">
                  {f.category || t("common_document")} · {formatDate(f.created_at)}
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={async () => {
                  const { data } = await supabase.storage
                    .from("medical-files")
                    .createSignedUrl(f.storage_path, 60);
                  if (data?.signedUrl) window.open(data.signedUrl, "_blank");
                }}
              >
                <Download className="h-4 w-4" />
              </Button>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
