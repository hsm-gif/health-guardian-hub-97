import { createFileRoute } from "@tanstack/react-router";
import { PaymentsOverview } from "@/components/payments/PaymentsOverview";

export const Route = createFileRoute("/_authenticated/admin/payments")({
  component: PaymentsOverview,
});
