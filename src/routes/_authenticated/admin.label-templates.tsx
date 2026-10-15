import { createFileRoute } from "@tanstack/react-router";
import { AdminLabelTemplates } from "@/components/admin/LabelTemplates";

export const Route = createFileRoute("/_authenticated/admin/label-templates")({
  component: AdminLabelTemplates,
});
