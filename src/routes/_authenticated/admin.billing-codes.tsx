import { createFileRoute } from "@tanstack/react-router";
import { AdminBillingCodes } from "@/components/admin/BillingCodes";

export const Route = createFileRoute("/_authenticated/admin/billing-codes")({
  component: AdminBillingCodes,
});
