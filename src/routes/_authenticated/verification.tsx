import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  getMyVerification,
  submitVerification,
} from "@/lib/verification.functions";

export const Route = createFileRoute("/_authenticated/verification")({
  component: VerificationPage,
});

type DocType = "cni" | "passport" | "medical_license" | "business_license";

type Verif = {
  id: string;
  status: string;
  id_document_type: string;
  ai_recommendation: string | null;
  ai_reasoning: string | null;
  reviewer_notes: string | null;
  rejection_reason: string | null;
  face_match_score: number | null;
  submitted_at: string;
} | null;

const BUCKET = "verification-docs";

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string; icon: typeof Clock }> = {
    pending: { label: "En attente", cls: "bg-amber-100 text-amber-800", icon: Clock },
    in_review: { label: "Analyse IA en cours", cls: "bg-blue-100 text-blue-800", icon: Loader2 },
    approved: { label: "Vérifié", cls: "bg-emerald-100 text-emerald-800", icon: CheckCircle2 },
    rejected: { label: "Refusé", cls: "bg-red-100 text-red-800", icon: XCircle },
    needs_more: { label: "Complément demandé", cls: "bg-orange-100 text-orange-800", icon: AlertCircle },
  };
  const m = map[status] ?? { label: status, cls: "bg-muted", icon: Clock };
  const Ic = m.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${m.cls}`}>
      <Ic className="h-3.5 w-3.5" /> {m.label}
    </span>
  );
}

function VerificationPage() {
  const { user, isDoctor, refreshRoles } = useAuth();
  const fetchMine = useServerFn(getMyVerification);
  const submit = useServerFn(submitVerification);

  const [loading, setLoading] = useState(true);
  const [verif, setVerif] = useState<Verif>(null);
  const [verifiedBadge, setVerifiedBadge] = useState(false);
  const [profileStatus, setProfileStatus] = useState<string>("unverified");

  const [docType, setDocType] = useState<DocType>(isDoctor ? "medical_license" : "cni");
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  const reload = async () => {
    setLoading(true);
    try {
      const r = await fetchMine();
      setVerif((r.verification as Verif) ?? null);
      setVerifiedBadge(!!r.profile?.verified_badge);
      setProfileStatus(r.profile?.verification_status ?? "unverified");
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canResubmit =
    !verif ||
    verif.status === "rejected" ||
    verif.status === "needs_more";

  const uploadOne = async (file: File, kind: string) => {
    if (!user) throw new Error("not authed");
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/${Date.now()}-${kind}.${ext}`;
    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { upsert: true, contentType: file.type });
    if (error) throw error;
    return path;
  };

  const onSubmit = async () => {
    if (!frontFile || !selfieFile) {
      toast.error("Le recto du document et le selfie sont obligatoires.");
      return;
    }
    setSubmitting(true);
    try {
      const frontPath = await uploadOne(frontFile, "front");
      const backPath = backFile ? await uploadOne(backFile, "back") : null;
      const selfiePath = await uploadOne(selfieFile, "selfie");
      await submit({
        data: {
          id_document_type: docType,
          id_document_front_path: frontPath,
          id_document_back_path: backPath,
          selfie_path: selfiePath,
        },
      });
      toast.success("Demande envoyée. Analyse en cours.");
      setFrontFile(null);
      setBackFile(null);
      setSelfieFile(null);
      setStep(1);
      await reload();
      await refreshRoles();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Échec de l'envoi");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Chargement…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-sky-600" />
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            Vérification d'identité
            <VerifiedBadge verified={verifiedBadge} />
          </h1>
          <p className="text-sm text-muted-foreground">
            Obtenez le badge bleu et débloquez toutes les fonctionnalités.
          </p>
        </div>
      </div>

      {isDoctor && profileStatus !== "verified" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Accès médecin restreint</AlertTitle>
          <AlertDescription>
            En tant que médecin, l'accès aux dossiers des patients nécessite une
            vérification d'identité validée (pièce + reconnaissance faciale).
          </AlertDescription>
        </Alert>
      )}

      {verif && (
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Statut actuel</h2>
            <StatusBadge status={verif.status} />
          </div>
          <div className="text-sm text-muted-foreground">
            Soumis le {new Date(verif.submitted_at).toLocaleString()}
          </div>
          {verif.face_match_score !== null && (
            <div className="text-sm">
              Score de correspondance faciale :{" "}
              <Badge variant="outline">{Math.round(verif.face_match_score * 100)}%</Badge>
            </div>
          )}
          {verif.ai_recommendation && (
            <div className="text-sm">
              Recommandation IA : <Badge>{verif.ai_recommendation}</Badge>
            </div>
          )}
          {verif.ai_reasoning && (
            <p className="rounded-md bg-muted p-3 text-xs">{verif.ai_reasoning}</p>
          )}
          {verif.rejection_reason && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Motif du refus</AlertTitle>
              <AlertDescription>{verif.rejection_reason}</AlertDescription>
            </Alert>
          )}
          {verif.reviewer_notes && (
            <Alert>
              <AlertTitle>Note de l'administrateur</AlertTitle>
              <AlertDescription>{verif.reviewer_notes}</AlertDescription>
            </Alert>
          )}
          <Button variant="outline" size="sm" onClick={reload}>
            <RefreshCw className="mr-2 h-4 w-4" /> Actualiser
          </Button>
        </Card>
      )}

      {verifiedBadge && (
        <Card className="p-5 border-emerald-200 bg-emerald-50/40">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            <div>
              <div className="font-semibold">Compte vérifié</div>
              <div className="text-sm text-muted-foreground">
                Votre badge bleu est actif.
              </div>
            </div>
            <Link to="/dashboard" className="ml-auto">
              <Button>Accéder au tableau de bord</Button>
            </Link>
          </div>
        </Card>
      )}

      {canResubmit && !verifiedBadge && (
        <Card className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Nouvelle demande</h2>
            <span className="text-xs text-muted-foreground">Étape {step}/4</span>
          </div>

          {step === 1 && (
            <div className="space-y-3">
              <Label>Type de pièce</Label>
              <Select value={docType} onValueChange={(v) => setDocType(v as DocType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cni">Carte d'identité nationale</SelectItem>
                  <SelectItem value="passport">Passeport</SelectItem>
                  <SelectItem value="medical_license">
                    Licence / diplôme médical {isDoctor && "(recommandé)"}
                  </SelectItem>
                  <SelectItem value="business_license">Licence commerciale</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={() => setStep(2)} className="w-full">Continuer</Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <Label>Recto du document</Label>
              <FilePicker file={frontFile} onChange={setFrontFile} icon={<FileText />} label="Choisir / photographier" />
              <Label>Verso (facultatif)</Label>
              <FilePicker file={backFile} onChange={setBackFile} icon={<FileText />} label="Choisir / photographier" />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(1)}>Retour</Button>
                <Button onClick={() => setStep(3)} disabled={!frontFile} className="flex-1">
                  Continuer
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <Label>Selfie de vérification {isDoctor && "(obligatoire)"}</Label>
              <p className="text-xs text-muted-foreground">
                Cadrez votre visage. L'IA comparera ce selfie à la photo de votre pièce.
              </p>
              <SelfieCapture file={selfieFile} onChange={setSelfieFile} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(2)}>Retour</Button>
                <Button onClick={() => setStep(4)} disabled={!selfieFile} className="flex-1">
                  Continuer
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="rounded-md bg-muted p-4 text-sm space-y-1">
                <div>Type : <b>{docType}</b></div>
                <div>Recto : {frontFile?.name ?? "—"}</div>
                <div>Verso : {backFile?.name ?? "—"}</div>
                <div>Selfie : {selfieFile?.name ?? "—"}</div>
              </div>
              <p className="text-xs text-muted-foreground">
                En soumettant, vous acceptez le traitement automatisé de vos documents
                à des fins de vérification. Ils restent privés et ne sont accessibles
                qu'à vous et à l'administrateur de la plateforme.
              </p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(3)}>Retour</Button>
                <Button onClick={onSubmit} disabled={submitting} className="flex-1">
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  Envoyer ma demande
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function FilePicker({
  file,
  onChange,
  icon,
  label,
}: {
  file: File | null;
  onChange: (f: File | null) => void;
  icon: React.ReactNode;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => onChange(e.target.files?.[0] ?? null)}
      />
      <Button type="button" variant="outline" className="w-full" onClick={() => ref.current?.click()}>
        <span className="mr-2 h-4 w-4">{icon}</span>
        {file ? file.name : label}
      </Button>
    </div>
  );
}

function SelfieCapture({
  file,
  onChange,
}: {
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [active, setActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setActive(true);
    } catch (e) {
      toast.error("Caméra indisponible — utilisez l'import de fichier.");
    }
  };

  const stop = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setActive(false);
  };

  useEffect(() => () => stop(), []);

  const capture = () => {
    const v = videoRef.current;
    const c = canvasRef.current;
    if (!v || !c) return;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")?.drawImage(v, 0, 0);
    c.toBlob((blob) => {
      if (!blob) return;
      const f = new File([blob], `selfie-${Date.now()}.jpg`, { type: "image/jpeg" });
      onChange(f);
      stop();
    }, "image/jpeg", 0.9);
  };

  return (
    <div className="space-y-2">
      {!active && !file && (
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={start}>
            <Camera className="mr-2 h-4 w-4" /> Activer la caméra
          </Button>
          <Button type="button" variant="outline" className="flex-1" onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" /> Importer
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={(e) => onChange(e.target.files?.[0] ?? null)}
          />
        </div>
      )}
      {active && (
        <div className="space-y-2">
          <video ref={videoRef} className="w-full rounded-md bg-black" muted playsInline />
          <div className="flex gap-2">
            <Button type="button" onClick={capture} className="flex-1">
              <Camera className="mr-2 h-4 w-4" /> Capturer
            </Button>
            <Button type="button" variant="outline" onClick={stop}>Annuler</Button>
          </div>
        </div>
      )}
      {file && !active && (
        <div className="space-y-2">
          <img
            src={URL.createObjectURL(file)}
            alt="Selfie"
            className="w-full rounded-md"
          />
          <Button type="button" variant="outline" onClick={() => onChange(null)}>
            Reprendre
          </Button>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
