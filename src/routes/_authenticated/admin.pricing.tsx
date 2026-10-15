import { createFileRoute } from "@tanstack/react-router";
import { AdminPricingPage } from "@/components/admin/Pricing";

export const Route = createFileRoute("/_authenticated/admin/pricing")({
  component: AdminPricingPage,
});
