import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, CreditCard } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/patient/transactions")({
  head: () => ({
    meta: [
      { title: "Transactions" },
      { name: "description", content: "Historique de vos paiements et factures." },
    ],
  }),
  component: PatientTransactionsPage,
});

function PatientTransactionsPage() {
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

  const { data: invoices = [] } = useQuery({
    queryKey: ["patient-invoices", patientId],
    queryFn: async () => {
      if (!patientId) return [];
      const { data } = await supabase
        .from("invoices")
        .select("*, payments(*)")
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
    enabled: !!patientId,
  });

  return (
    <div className="container mx-auto max-w-3xl p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Button asChild variant="ghost" size="icon">
          <Link to="/patient" aria-label={t("nav_back")}>
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <h1 className="text-xl font-semibold">{t("common_transactions")}</h1>
      </div>

      {invoices.length === 0 ? (
        <p className="text-center text-muted-foreground py-16">{t("pt_no_transactions")}</p>
      ) : (
        <div className="space-y-2">
          {invoices.map((inv) => (
            <Card key={inv.id} className="p-3 flex items-center gap-3">
              <CreditCard className="h-5 w-5 text-primary shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">
                  {t("ui_number_short")} {inv.invoice_number}
                </div>
                <div className="text-xs text-muted-foreground">{formatDate(inv.created_at)}</div>
              </div>
              <div className="text-end">
                <div className="font-semibold">
                  {Number(inv.total).toFixed(2)} {inv.currency}
                </div>
                <Badge
                  variant={inv.status === "paid" ? "default" : "secondary"}
                  className="text-[10px]"
                >
                  {statusLabel(t, inv.status)}
                </Badge>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
