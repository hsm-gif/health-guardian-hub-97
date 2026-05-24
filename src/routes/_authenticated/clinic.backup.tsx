import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Download, FileJson, ShieldCheck, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { exportClinicData } from "@/lib/clinic-backup.functions";

export const Route = createFileRoute("/_authenticated/clinic/backup")({
  component: ClinicBackupPage,
  head: () => ({
    meta: [
      { title: "Sauvegarde & portabilité des données" },
      {
        name: "description",
        content:
          "Exportez vos données cliniques en un clic — patients, visites, ordonnances, RDV, factures.",
      },
    ],
  }),
});

function ClinicBackupPage() {
  const exportFn = useServerFn(exportClinicData);
  const [loading, setLoading] = useState(false);
  const [lastExport, setLastExport] = useState<{
    at: string;
    counts: Record<string, number>;
  } | null>(null);

  const handleExport = async () => {
    setLoading(true);
    try {
      const payload = await exportFn();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      a.download = `clinic-backup-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setLastExport({ at: payload.exported_at, counts: payload.counts });
      toast.success("Sauvegarde téléchargée");
    } catch (e: any) {
      toast.error(e?.message ?? "Échec de l'export");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto py-8 space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-bold">Sauvegarde & portabilité</h1>
        <p className="text-muted-foreground mt-1">
          Téléchargez une copie complète de vos données cliniques au format JSON.
          Vos données restent vôtres — exportables à tout moment.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileJson className="h-5 w-5" />
            Export complet
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-sm text-muted-foreground space-y-1">
            <p>Le fichier exporté contiendra :</p>
            <ul className="list-disc list-inside space-y-0.5 ml-2">
              <li>Fiches patients (auxquelles vous avez accès)</li>
              <li>Historique des visites & diagnostics</li>
              <li>Ordonnances délivrées</li>
              <li>Rendez-vous</li>
              <li>Factures</li>
            </ul>
          </div>

          <Button onClick={handleExport} disabled={loading} size="lg">
            <Download className="h-4 w-4" />
            {loading ? "Préparation…" : "Télécharger la sauvegarde"}
          </Button>

          {lastExport && (
            <div className="rounded-md border bg-muted/50 p-3 text-sm space-y-1">
              <p className="font-medium">
                Dernier export : {new Date(lastExport.at).toLocaleString()}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(lastExport.counts).map(([k, v]) => (
                  <Badge key={k} variant="secondary">
                    {v} {k}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-green-600" />
            Sécurité & RGPD
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>
            L'export respecte les règles d'accès (RLS) : vous ne récupérez que
            les données que vous avez le droit de consulter.
          </p>
          <p>
            Chaque export est journalisé dans le journal d'audit médical.
          </p>
          <p className="flex items-start gap-2 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>
              Le fichier contient des données de santé sensibles. Stockez-le
              chiffré et limitez sa diffusion.
            </span>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
