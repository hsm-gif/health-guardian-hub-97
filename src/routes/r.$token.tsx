import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Lock, FileText } from "lucide-react";

export const Route = createFileRoute("/r/$token")({
  component: ResultsPortal,
  head: () => ({
    meta: [
      { title: "Mes résultats" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
});

type Meta = { initials: string; collectedAt: string; status: string };
type LabResult = {
  analyte: string;
  value: string;
  unit: string | null;
  ref_low: number | null;
  ref_high: number | null;
  ref_text: string | null;
  flag: string | null;
  observed_at: string | null;
};
type Sample = {
  id: string;
  patient_name: string;
  collected_at: string;
  test_type: string;
  validated_at: string | null;
};

function ResultsPortal() {
  const { token } = Route.useParams();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [data, setData] = useState<{ sample: Sample; results: LabResult[] } | null>(
    null,
  );
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/public/results/${token}`);
        if (!res.ok) {
          setError(res.status === 410 ? "Lien expiré" : "Lien invalide");
        } else {
          setMeta(await res.json());
        }
      } catch {
        setError("Erreur réseau");
      } finally {
        setLoadingMeta(false);
      }
    })();
  }, [token]);

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setVerifying(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/results/${token}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (res.status === 429) {
        setError("Trop de tentatives, réessayez dans 30 minutes.");
      } else if (res.status === 410) {
        setError("Lien expiré");
      } else if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setAttemptsLeft(body.attemptsLeft ?? null);
        setError("PIN incorrect");
      } else {
        const body = await res.json();
        setData(body);
      }
    } catch {
      setError("Erreur réseau");
    } finally {
      setVerifying(false);
    }
  }

  if (loadingMeta)
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    );

  if (!meta)
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Lien indisponible</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {error ?? "Ce lien de résultats n'est plus actif."}
            </p>
          </CardContent>
        </Card>
      </div>
    );

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-6">
      <Card className="w-full max-w-2xl">
        {!data ? (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="size-5" /> Accès résultats — {meta.initials}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-muted-foreground">
                Prélèvement du{" "}
                {new Date(meta.collectedAt).toLocaleDateString("fr-FR")}.
                Saisissez le PIN à 6 chiffres reçu par SMS.
              </p>
              <form onSubmit={verify} className="space-y-3">
                <Label htmlFor="pin">PIN</Label>
                <Input
                  id="pin"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  required
                />
                {error && (
                  <p className="text-sm text-destructive">
                    {error}
                    {attemptsLeft !== null && ` (${attemptsLeft} restantes)`}
                  </p>
                )}
                <Button
                  type="submit"
                  disabled={verifying || pin.length !== 6}
                  className="w-full"
                >
                  {verifying && <Loader2 className="mr-2 size-4 animate-spin" />}
                  Accéder
                </Button>
              </form>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="size-5" /> Résultats —{" "}
                {data.sample.patient_name}
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {data.sample.test_type} • prélevé le{" "}
                {new Date(data.sample.collected_at).toLocaleString("fr-FR")}
                {data.sample.validated_at && (
                  <>
                    {" • validé le "}
                    {new Date(data.sample.validated_at).toLocaleString("fr-FR")}
                  </>
                )}
              </p>
            </CardHeader>
            <CardContent>
              <table className="w-full text-sm">
                <thead className="border-b text-left">
                  <tr>
                    <th className="py-2">Analyte</th>
                    <th>Valeur</th>
                    <th>Réf.</th>
                    <th>Flag</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((r, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2 font-medium">{r.analyte}</td>
                      <td>
                        {r.value} {r.unit ?? ""}
                      </td>
                      <td className="text-muted-foreground">
                        {r.ref_text ??
                          (r.ref_low !== null && r.ref_high !== null
                            ? `${r.ref_low} – ${r.ref_high}`
                            : "—")}
                      </td>
                      <td>
                        {r.flag && (
                          <Badge
                            variant={
                              r.flag === "H" || r.flag === "L"
                                ? "destructive"
                                : "secondary"
                            }
                          >
                            {r.flag}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                  {data.results.length === 0 && (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-6 text-center text-muted-foreground"
                      >
                        Aucun résultat final disponible.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
