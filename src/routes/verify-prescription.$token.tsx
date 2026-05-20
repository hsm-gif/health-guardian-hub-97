import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ShieldCheck, ShieldX, Loader2 } from "lucide-react";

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
  const { token } = Route.useParams();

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
          <h1 className="text-2xl font-bold">Vérification d'ordonnance</h1>
          <p className="text-sm text-muted-foreground mt-1">
            MediLink · Authentification numérique
          </p>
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
            <AlertTitle>Erreur de vérification</AlertTitle>
            <AlertDescription>
              Impossible de vérifier ce QR code. Le lien est peut-être invalide.
            </AlertDescription>
          </Alert>
        )}

        {!isLoading && !error && !data && (
          <Alert variant="destructive">
            <ShieldX className="h-4 w-4" />
            <AlertTitle>Ordonnance introuvable</AlertTitle>
            <AlertDescription>
              Ce QR code ne correspond à aucune ordonnance enregistrée.
            </AlertDescription>
          </Alert>
        )}

        {data && (
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">
                  {data.is_valid ? "Ordonnance valide" : "Ordonnance non valide"}
                </CardTitle>
                {data.is_valid ? (
                  <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                    <ShieldCheck className="h-3 w-3" /> Authentique
                  </Badge>
                ) : (
                  <Badge variant="destructive" className="gap-1">
                    <ShieldX className="h-3 w-3" />
                    {data.revoked_at ? "Révoquée" : "Non signée"}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {data.revoked_at && (
                <Alert variant="destructive">
                  <AlertTitle>Ordonnance révoquée</AlertTitle>
                  <AlertDescription>
                    {data.revoked_reason ?? "Aucun motif fourni."}
                  </AlertDescription>
                </Alert>
              )}

              <Field label="Médicament" value={data.medication} />
              {data.dosage && <Field label="Dosage" value={data.dosage} />}
              {data.frequency && <Field label="Fréquence" value={data.frequency} />}
              {data.duration && <Field label="Durée" value={data.duration} />}
              {data.notes && <Field label="Notes" value={data.notes} />}

              <div className="border-t pt-4 grid grid-cols-2 gap-4 text-sm">
                <Field label="Médecin" value={data.doctor_name} />
                <Field label="Patient" value={data.patient_initials} />
                {data.signed_at && (
                  <Field
                    label="Signée le"
                    value={new Date(data.signed_at).toLocaleString("fr-FR")}
                  />
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <p className="text-xs text-center text-muted-foreground">
          Vérification effectuée par MediLink · Données chiffrées et signées numériquement
        </p>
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
