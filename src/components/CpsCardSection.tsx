import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Loader2, IdCard, Upload, ScanText } from "lucide-react";
import { getMyCpsCard, registerCpsCard, ocrCpsDocument } from "@/lib/cps.functions";

export function CpsCardSection() {
  const fetchCard = useServerFn(getMyCpsCard);
  const submitCard = useServerFn(registerCpsCard);
  const ocrDoc = useServerFn(ocrCpsDocument);
  const fileRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [ocring, setOcring] = useState(false);
  const [card, setCard] = useState<any>(null);
  const [form, setForm] = useState({
    rpps: "",
    cps_serial: "",
    issuer: "",
    valid_from: "",
    valid_to: "",
    certificate_pem: "",
    document_path: "",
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
          document_path: data.document_path ?? "",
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

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Non authentifié");
      const ext = file.name.split(".").pop() ?? "jpg";
      const path = `cps/${user.id}/card-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("verification-docs")
        .upload(path, file, { upsert: true });
      if (error) throw error;
      setForm((f) => ({ ...f, document_path: path }));
      toast.success("Scan téléversé");
    } catch (e: any) {
      toast.error(e.message);
    }
    setUploading(false);
  };

  const runOcr = async () => {
    if (!form.document_path) return;
    setOcring(true);
    try {
      const ocr = await ocrDoc({ data: { document_path: form.document_path } });
      setForm((f) => ({
        ...f,
        rpps: ocr.extracted_rpps && /^\d{11}$/.test(ocr.extracted_rpps) ? ocr.extracted_rpps : f.rpps,
        cps_serial: ocr.extracted_serial ?? f.cps_serial,
        issuer: ocr.extracted_issuer ?? f.issuer,
        valid_from: ocr.extracted_valid_from ?? f.valid_from,
        valid_to: ocr.extracted_valid_to ?? f.valid_to,
      }));
      toast.success(
        `OCR effectué (confiance ${Math.round((ocr.confidence ?? 0) * 100)}%)`,
      );
    } catch (e: any) {
      toast.error(e.message);
    }
    setOcring(false);
  };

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
  const expiresAt = card?.expires_at ? new Date(card.expires_at) : null;
  const expiresSoon =
    expiresAt && expiresAt.getTime() - Date.now() < 30 * 86400_000;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <IdCard className="h-5 w-5 text-primary" />
          Carte Professionnelle de Santé (CPS)
        </CardTitle>
        <CardDescription>
          Enregistrez votre carte CPS et téléversez un scan : l'OCR pré-remplit le
          formulaire. La validation est annuelle.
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
              <div className="flex items-center gap-2 text-sm flex-wrap">
                <span className="text-muted-foreground">Statut :</span>
                {statusBadge(card.status)}
                {expiresAt && (
                  <Badge variant={expiresSoon ? "destructive" : "outline"}>
                    Expire le {expiresAt.toLocaleDateString("fr-FR")}
                  </Badge>
                )}
              </div>
            )}
            {card?.status === "verified" && expiresSoon && (
              <Alert variant="destructive">
                <AlertTitle>Recertification annuelle bientôt requise</AlertTitle>
                <AlertDescription>
                  Renouvelez votre CPS avant la date d'expiration.
                </AlertDescription>
              </Alert>
            )}
            {card?.status === "rejected" && card.verification_notes && (
              <Alert variant="destructive">
                <AlertTitle>Demande rejetée</AlertTitle>
                <AlertDescription>{card.verification_notes}</AlertDescription>
              </Alert>
            )}

            {/* Upload + OCR */}
            <div className="rounded-md border p-3 space-y-2 bg-muted/30">
              <Label>Scan de la carte (recto)</Label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUpload(f);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading || !editable}
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4 mr-2" />
                  )}
                  Téléverser un scan
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={runOcr}
                  disabled={!form.document_path || ocring || !editable}
                >
                  {ocring ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <ScanText className="h-4 w-4 mr-2" />
                  )}
                  Lancer l'OCR
                </Button>
                {form.document_path && (
                  <span className="text-xs text-muted-foreground self-center">
                    {form.document_path.split("/").pop()}
                  </span>
                )}
              </div>
              {card?.ocr_extracted && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-muted-foreground">
                    Résultat OCR (confiance{" "}
                    {Math.round(((card.ocr_extracted as any).confidence ?? 0) * 100)}%)
                  </summary>
                  <pre className="mt-1 bg-background p-2 rounded overflow-x-auto">
                    {JSON.stringify(card.ocr_extracted, null, 2)}
                  </pre>
                </details>
              )}
            </div>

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
                rows={4}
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
