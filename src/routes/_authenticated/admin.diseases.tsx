import { createFileRoute } from "@tanstack/react-router";
import { AdminDiseasesPage } from "@/components/admin/Diseases";
import { Icd10Import } from "@/components/admin/Icd10Import";

export const Route = createFileRoute("/_authenticated/admin/diseases")({
  component: DiseasesAndCodes,
});

// Diseases followed by the epidemiology, and import of the full ICD-10 used
// to code consultations (P4 / M3).
function DiseasesAndCodes() {
  return (
    <div className="space-y-6">
      <AdminDiseasesPage />
      <Icd10Import />
    </div>
  );
}
