import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { startSponsorship, submitPaymentProof } from "@/lib/ads.functions";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, CheckCircle2, Upload, Sparkles } from "lucide-react";

type Pkg = {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  impressions: number;
  price: number;
  currency: string;
};

export function SponsorPostDialog({
  open,
  onOpenChange,
  postId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  postId: string;
}) {
  const { user } = useAuth();
  const startFn = useServerFn(startSponsorship);
  const proofFn = useServerFn(submitPaymentProof);

  const [packages, setPackages] = useState<Pkg[]>([]);
  const [pkgId, setPkgId] = useState<string>("");
  const [cities, setCities] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const [keywords, setKeywords] = useState("");

  const [step, setStep] = useState<"setup" | "pay" | "done">("setup");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [sponsorId, setSponsorId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStep("setup");
    setOrderId(null);
    setSponsorId(null);
    supabase
      .from("ad_packages")
      .select("id,name,description,duration_days,impressions,price,currency")
      .eq("active", true)
      .order("sort_order")
      .then(({ data }) => {
        const list = (data ?? []) as Pkg[];
        setPackages(list);
        if (list.length && !pkgId) setPkgId(list[0].id);
      });
  }, [open]);

  const toggleRole = (r: string) =>
    setRoles((rs) => (rs.includes(r) ? rs.filter((x) => x !== r) : [...rs, r]));

  const submitSetup = async () => {
    if (!pkgId) return toast.error("Choisir un forfait");
    setSubmitting(true);
    try {
      const res = await startFn({
        data: {
          post_id: postId,
          package_id: pkgId,
          target_roles: roles,
          target_cities: cities
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 10),
          target_keywords: keywords
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 15),
          payment_method: "manual",
        },
      });
      setOrderId(res.order_id);
      setSponsorId(res.sponsored_post_id);
      setStep("pay");
      toast.success("Sponsorisation créée — finalisez le paiement");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erreur";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const uploadProof = async (file: File) => {
    if (!user || !orderId) return;
    setUploading(true);
    const path = `${user.id}/${orderId}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage
      .from("ads-payment-proofs")
      .upload(path, file, { upsert: false });
    if (error) {
      toast.error(error.message);
      setUploading(false);
      return;
    }
    try {
      await proofFn({ data: { order_id: orderId, payment_proof_path: path } });
      toast.success("Preuve envoyée — en attente de validation");
      setStep("done");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erreur";
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const pkg = packages.find((p) => p.id === pkgId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" /> Sponsoriser cette publication
          </DialogTitle>
          <DialogDescription>
            Boostez votre publication pour qu'elle apparaisse en haut du fil et dans les salles d'attente.
          </DialogDescription>
        </DialogHeader>

        {step === "setup" && (
          <div className="space-y-4">
            <div>
              <Label>Forfait</Label>
              <div className="mt-2 grid gap-2">
                {packages.map((p) => (
                  <Card
                    key={p.id}
                    onClick={() => setPkgId(p.id)}
                    className={`cursor-pointer border-2 p-3 transition ${
                      pkgId === p.id ? "border-primary bg-primary/5" : "border-border"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-semibold">{p.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.duration_days}j · {p.impressions.toLocaleString()} vues
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold">{p.price.toLocaleString()} </div>
                        <div className="text-xs text-muted-foreground">{p.currency}</div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>

            <div>
              <Label>Audience cible (optionnel)</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  ["doctor", "Médecins"],
                  ["patient", "Patients"],
                  ["clinic_admin", "Cliniques"],
                  ["lab_technician", "Laboratoires"],
                  ["supplier", "Fournisseurs"],
                ].map(([k, l]) => (
                  <Badge
                    key={k}
                    variant={roles.includes(k) ? "default" : "outline"}
                    className="cursor-pointer"
                    onClick={() => toggleRole(k)}
                  >
                    {l}
                  </Badge>
                ))}
              </div>
            </div>

            <div>
              <Label>Villes (séparées par virgule)</Label>
              <Input
                value={cities}
                onChange={(e) => setCities(e.target.value)}
                placeholder="Alger, Oran, Constantine"
              />
            </div>

            <div>
              <Label>Mots-clés d'intérêt</Label>
              <Input
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="cardiologie, diabète, échographie"
              />
            </div>

            <DialogFooter>
              <Button onClick={submitSetup} disabled={submitting || !pkgId}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Continuer vers le paiement
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "pay" && (
          <div className="space-y-4">
            <Card className="space-y-1 p-4">
              <div className="text-sm text-muted-foreground">Montant à régler</div>
              <div className="text-2xl font-bold">
                {pkg?.price.toLocaleString()} {pkg?.currency}
              </div>
            </Card>

            <div className="rounded-lg border bg-muted/30 p-4 text-sm">
              <div className="mb-2 font-semibold">Virement bancaire</div>
              <div className="space-y-1 text-xs">
                <div>
                  <span className="text-muted-foreground">Bénéficiaire:</span>{" "}
                  Sahaty Plateforme SARL
                </div>
                <div>
                  <span className="text-muted-foreground">RIB:</span> 002 00 123456789 12
                </div>
                <div>
                  <span className="text-muted-foreground">Banque:</span> CPA Algérie
                </div>
                <div>
                  <span className="text-muted-foreground">Référence:</span>{" "}
                  <code className="rounded bg-muted px-1">{orderId?.slice(0, 8)}</code>
                </div>
              </div>
            </div>

            <div>
              <Label>Importer la preuve de virement</Label>
              <Input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => e.target.files?.[0] && uploadProof(e.target.files[0])}
                disabled={uploading}
              />
              {uploading && (
                <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> Téléversement…
                </div>
              )}
            </div>

            <p className="text-xs text-muted-foreground">
              💳 Le paiement Stripe en ligne sera disponible prochainement.
            </p>
          </div>
        )}

        {step === "done" && (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-500" />
            <div className="font-semibold">Demande envoyée</div>
            <p className="max-w-sm text-sm text-muted-foreground">
              Un administrateur va vérifier votre virement. Vous recevrez une notification à la
              validation.
            </p>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Fermer
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
