import { createFileRoute } from "@tanstack/react-router";
import { AdminDiseasesPage } from "@/components/admin/Diseases";

export const Route = createFileRoute("/_authenticated/admin/diseases")({
  component: AdminDiseasesPage,
});
