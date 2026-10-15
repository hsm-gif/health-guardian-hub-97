import { createFileRoute } from "@tanstack/react-router";
import { ClinicLetterheadPage } from "@/components/letterhead/LetterheadPage";

// The laboratory's administrator designs its printed documents (invoices,
// sample reports): header, footer, logo, accreditation and details.
export const Route = createFileRoute("/_authenticated/lab/documents")({
  component: () => (
    <ClinicLetterheadPage kinds={["lab"]} title="lh_lab_title" description="lh_lab_desc" />
  ),
});
