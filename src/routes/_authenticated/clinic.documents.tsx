import { createFileRoute } from "@tanstack/react-router";
import { ClinicLetterheadPage } from "@/components/letterhead/LetterheadPage";

// The clinic's administrator designs its printed prescriptions and, when the
// clinic has a laboratory, its lab documents (header, footer, logo, details).
export const Route = createFileRoute("/_authenticated/clinic/documents")({
  component: () => (
    <ClinicLetterheadPage
      kinds={["prescription", "lab"]}
      title="lh_clinic_title"
      description="lh_clinic_desc"
    />
  ),
});
