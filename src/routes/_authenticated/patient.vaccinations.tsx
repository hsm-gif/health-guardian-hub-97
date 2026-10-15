import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Syringe } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common/PageStates";
import { VaccinationsTab } from "@/components/patients/VaccinationsTab";

// É5 / 3.8 — The patient's own vaccination record (read only), with the
// doses due according to the national calendar.
export const Route = createFileRoute("/_authenticated/patient/vaccinations")({
  component: PatientVaccinationsPage,
});

function PatientVaccinationsPage() {
  const { t } = useI18n();
  const { user } = useAuth();

  const { data: patient, isLoading } = useQuery({
    queryKey: ["patient-self-vaccinations", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from("patients")
        .select("id, date_of_birth")
        .eq("user_id", user!.id)
        .maybeSingle();
      return data;
    },
  });

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-4">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/patient">
          <ChevronLeft className="h-4 w-4" /> {t("back")}
        </Link>
      </Button>
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Syringe className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_my_vaccinations")}</h1>
          <p className="text-sm text-muted-foreground">{t("vac_patient_intro")}</p>
        </div>
      </div>
      {isLoading ? (
        <LoadingState />
      ) : !patient ? (
        <p className="text-sm text-muted-foreground">{t("vac_patient_no_record")}</p>
      ) : (
        <VaccinationsTab patientId={patient.id} birthDate={patient.date_of_birth} readOnly />
      )}
    </div>
  );
}
