import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ShieldCheck, ShieldX, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/verify-prescription/$token")({
  component: VerifyPage,
  head: () => ({
    meta: [
      { title: "Vérification d'ordonnance · MediLink" },
      {
        name: "description",
        content: "Vérifier l'authenticité d'une ordonnance médicale via son QR code.",
      },
    ],
  }),
});

type VerifyResult = {
  prescription_id: string;
  medication: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  notes: string | null;
  signed_at: string | null;
  revoked_at: string | null;
  revoked_reason: string | null;
  doctor_name: string;
  patient_initials: string;
  is_valid: boolean;
};

function VerifyPage() {
  const { lang, t } = useI18n();
  const { token } = Route.useParams();
  // A signed-in pharmacist continues in the pharmacy space (dispensing).
  const { roles } = useAuth();
  const isPharmacist = roles.includes("pharmacist");

  const { data, isLoading, error } = useQuery<VerifyResult | null>({
    queryKey: ["verify-prescription", token],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("verify_prescription_by_token", {
        _token: token,
      });
      if (error) throw error;
      const row = Array.isArray(data) ? data[0] : data;
      return (row as VerifyResult) ?? null;
    },
  });

  return (
    <div className="min-h-screen bg-background py-12 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{t("rx_verify_title")}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t("rx_verify_brand")}</p>
        </div>

        {isLoading && (
          <Card>
            <CardContent className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        )}

        {error && (
          <Alert variant="destructive">
            <ShieldX className="h-4 w-4" />
            <AlertTitle>{t("rx_verify_error")}</AlertTitle>
            <AlertDescription>{t("rx_verify_error_desc")}</AlertDescription>
          </Alert>
        )}

        {!isLoading && !error && !data && (
          <Alert variant="destructive">
            <ShieldX className="h-4 w-4" />
            <AlertTitle>{t("rx_not_found")}</AlertTitle>
            <AlertDescription>{t("rx_not_found_desc")}</AlertDescription>
          </Alert>
        )}

        {data && (
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">
                  {data.is_valid ? t("rx_valid") : t("rx_invalid")}
                </CardTitle>
                {data.is_valid ? (
                  <Badge className="gap-1 bg-success hover:bg-success">
                    <ShieldCheck className="h-3 w-3" /> {t("rx_authentic")}
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <ShieldX className="h-3 w-3" />
                    {data.revoked_at ? t("rx_revoked_short") : t("rx_unsigned")}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.revoked_at && (
                <Alert variant="destructive">
                  <AlertTitle>{t("rx_revoked")}</AlertTitle>
                  <AlertDescription>{data.revoked_reason ?? t("rx_no_reason")}</AlertDescription>
                </Alert>
              )}

              <Field label={t("medication")} value={data.medication} />
              {data.dosage && <Field label={t("dosage")} value={data.dosage} />}
              {data.frequency && <Field label={t("frequency")} value={data.frequency} />}
              {data.duration && <Field label={t("duration")} value={data.duration} />}
              {data.notes && <Field label={t("notes")} value={data.notes} />}

              <div className="border-t pt-4 grid grid-cols-2 gap-4 text-sm">
                <Field label={t("doctor")} value={data.doctor_name} />
                <Field label={t("dash_patient")} value={data.patient_initials} />
                {data.signed_at && (
                  <Field label={t("rx_signed_on")} value={formatDateTime(data.signed_at, lang)} />
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {isPharmacist && data?.is_valid && (
          <Button asChild className="w-full">
            <Link to="/pharmacy/rx/$token" params={{ token }}>
              {t("pharma_open_in_space")}
            </Link>
          </Button>
        )}

        <p className="text-xs text-center text-muted-foreground">{t("rx_footer")}</p>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium break-words">{value}</p>
    </div>
  );
}
