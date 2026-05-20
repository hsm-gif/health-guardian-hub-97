import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, IdCard } from "lucide-react";
import { getMyCpsCard, registerCpsCard } from "@/lib/cps.functions";

export function CpsCardSection() {
  const fetchCard = useServerFn(getMyCpsCard);
  const submitCard = useServerFn(registerCpsCard);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [card, setCard] = useState<any>(null);
  const [form, setForm] = useState({
    rpps: "",
    cps_serial: "",
    issuer: "",
    valid_from: "",
    valid_to: "",
    certificate_pem: "",
  });

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchCard({});
      setCard(data);
      if (data) {
        setForm({
          rpps: data.rpps ?? "",
          cps_serial: data.cps_serial ?? "",
          issuer: data.issuer ?? "",
          valid_from: data.valid_from ?? "",
          valid_to: data.valid_to ?? "",
          certificate_pem: data.certificate_pem ?? "",
        });
      }
    } catch (e: any) {
      toast.error(e.message);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async () => {
    setSaving(true);
    try {
      await submitCard({ data: form });
      toast.success("CPS enregistrée — en attente de vérification");
      await load();
    } catch (e: any) {
      toast.error(e.message);
    }
    setSaving(false);
  };

  const statusBadge = (s: string) => {
    const v: Record<string, { label: string; variant: any }> = {
      pending: { label: "En attente", variant: "secondary" },
      verified: { label: "Vérifiée", variant: "default" },
      rejected: { label: "Rejetée", variant: "destructive" },
      revoked: { label: "Révoquée", variant: "destructive" },
    };
    return <Badge variant={v[s]?.variant ?? "secondary"}>{v[s]?.label ?? s}</Badge>;
  };

  const editable = !card || card.status === "pending" || card.status === "rejected";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IdCard className="h-5 w-5 text-primary" />
          Carte Professionnelle de Santé (CPS)
        </CardTitle>
        <CardDescription>
          Enregistrez votre numéro RPPS et les références de votre carte CPS pour
          renforcer l'authentification professionnelle et la signature électronique des
          prescriptions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
          </div>
        ) : (
          <>
            {card && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-muted-foreground">Statut :</span>
                {statusBadge(card.status)}
                {card.verified_at && (
                  <span className="text-xs text-muted-foreground">
                    le {new Date(card.verified_at).toLocaleDateString("fr-FR")}
                  </span>
                )}
              </div>
            )}
            {card?.status === "verified" && (
              <Alert>
                <AlertTitle>CPS vérifiée</AlertTitle>
                <AlertDescription>
                  Votre carte est validée. Contactez un administrateur pour toute mise à
                  jour.
                </AlertDescription>
              </Alert>
            )}
            {card?.status === "rejected" && card.verification_notes && (
              <Alert variant="destructive">
                <AlertTitle>Demande rejetée</AlertTitle>
                <AlertDescription>{card.verification_notes}</AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="rpps">Numéro RPPS (11 chiffres)</Label>
                <Input
                  id="rpps"
                  value={form.rpps}
                  onChange={(e) =>
                    setForm({ ...form, rpps: e.target.value.replace(/\D/g, "").slice(0, 11) })
                  }
                  disabled={!editable}
                  placeholder="10001234567"
                />
              </div>
              <div>
                <Label htmlFor="serial">Numéro de série CPS</Label>
                <Input
                  id="serial"
                  value={form.cps_serial}
                  onChange={(e) => setForm({ ...form, cps_serial: e.target.value })}
                  disabled={!editable}
                  placeholder="CPS3xxxxxxxxx"
                />
              </div>
              <div>
                <Label htmlFor="issuer">Autorité émettrice</Label>
                <Input
                  id="issuer"
                  value={form.issuer}
                  onChange={(e) => setForm({ ...form, issuer: e.target.value })}
                  disabled={!editable}
                  placeholder="ASIP Santé / IN Groupe"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="vf">Valide à partir de</Label>
                  <Input
                    id="vf"
                    type="date"
                    value={form.valid_from}
                    onChange={(e) => setForm({ ...form, valid_from: e.target.value })}
                    disabled={!editable}
                  />
                </div>
                <div>
                  <Label htmlFor="vt">Valide jusqu'au</Label>
                  <Input
                    id="vt"
                    type="date"
                    value={form.valid_to}
                    onChange={(e) => setForm({ ...form, valid_to: e.target.value })}
                    disabled={!editable}
                  />
                </div>
              </div>
            </div>
            <div>
              <Label htmlFor="pem">Certificat X.509 (PEM) — optionnel</Label>
              <Textarea
                id="pem"
                rows={5}
                value={form.certificate_pem}
                onChange={(e) => setForm({ ...form, certificate_pem: e.target.value })}
                disabled={!editable}
                placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----"
                className="font-mono text-xs"
              />
            </div>

            {editable && (
              <Button
                onClick={submit}
                disabled={saving || form.rpps.length !== 11 || form.cps_serial.length < 4}
              >
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {card ? "Mettre à jour" : "Enregistrer ma CPS"}
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
