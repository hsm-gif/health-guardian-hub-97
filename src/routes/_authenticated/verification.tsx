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
import { getMyVerification, submitVerification } from "@/lib/verification.functions";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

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
  const { t } = useI18n();
  const map: Record<string, { label: string; cls: string; icon: typeof Clock }> = {
    pending: { label: t("status_pending"), cls: "bg-warning/10 text-warning-ink", icon: Clock },
    in_review: { label: t("verif_ai_review"), cls: "bg-info/10 text-info", icon: Loader2 },
    approved: { label: t("dash_verified"), cls: "bg-success/10 text-success", icon: CheckCircle2 },
    rejected: {
      label: t("status_rejected"),
      cls: "bg-destructive/10 text-destructive",
      icon: XCircle,
    },
    needs_more: {
      label: t("st_needs_info"),
      cls: "bg-warning/10 text-warning-ink",
      icon: AlertCircle,
    },
  };
  const m = map[status] ?? { label: status, cls: "bg-muted", icon: Clock };
  const Ic = m.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${m.cls}`}
    >
      <Ic className="h-3.5 w-3.5" /> {m.label}
    </span>
  );
}

function VerificationPage() {
  const { t, lang } = useI18n();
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

  const canResubmit = !verif || verif.status === "rejected" || verif.status === "needs_more";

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
      toast.error(t("verif_doc_required"));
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
      toast.success(t("verif_submitted"));
      setFrontFile(null);
      setBackFile(null);
      setSelfieFile(null);
      setStep(1);
      await reload();
      await refreshRoles();
    } catch (e) {
      toast.error(errorText(e, t, "common_send_failed"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-muted-foreground">
        <Loader2 className="me-2 h-5 w-5 animate-spin" /> {t("state_loading")}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7 text-info" />
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {t("verif_title")}
            <VerifiedBadge verified={verifiedBadge} />
          </h1>
          <p className="text-sm text-muted-foreground">{t("verif_subtitle")}</p>
        </div>
      </div>

      {isDoctor && profileStatus !== "verified" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{t("verif_restricted")}</AlertTitle>
          <AlertDescription>{t("verif_restricted_desc")}</AlertDescription>
        </Alert>
      )}

      {verif && (
        <Card className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t("verif_current_status")}</h2>
            <StatusBadge status={verif.status} />
          </div>
          <div className="text-sm text-muted-foreground">
            {fmt(t("verif_submitted_on"), { date: formatDateTime(verif.submitted_at, lang) })}
          </div>
          {verif.face_match_score !== null && (
            <div className="text-sm">
              {t("verif_face_score")}{" "}
              <Badge variant="outline">{Math.round(verif.face_match_score * 100)}%</Badge>
            </div>
          )}
          {verif.ai_recommendation && (
            <div className="text-sm">
              {t("verif_ai_reco")} <Badge>{verif.ai_recommendation}</Badge>
            </div>
          )}
          {verif.ai_reasoning && (
            <p className="rounded-md bg-muted p-3 text-xs">{verif.ai_reasoning}</p>
          )}
          {verif.rejection_reason && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>{t("verif_reject_reason")}</AlertTitle>
              <AlertDescription>{verif.rejection_reason}</AlertDescription>
            </Alert>
          )}
          {verif.reviewer_notes && (
            <Alert>
              <AlertTitle>{t("verif_admin_note")}</AlertTitle>
              <AlertDescription>{verif.reviewer_notes}</AlertDescription>
            </Alert>
          )}
          <Button variant="outline" size="sm" onClick={reload}>
            <RefreshCw className="me-2 h-4 w-4" /> {t("common_refresh")}
          </Button>
        </Card>
      )}

      {verifiedBadge && (
        <Card className="p-5 border-success/30 bg-success/10">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-6 w-6 text-success" />
            <div>
              <div className="font-semibold">{t("verif_verified")}</div>
              <div className="text-sm text-muted-foreground">{t("verif_badge_active")}</div>
            </div>
            <Link to="/dashboard" className="ms-auto">
              <Button>{t("verif_go_dashboard")}</Button>
            </Link>
          </div>
        </Card>
      )}

      {canResubmit && !verifiedBadge && (
        <Card className="p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{t("verif_new_request")}</h2>
            <span className="text-xs text-muted-foreground">{fmt(t("verif_step"), { step })}</span>
          </div>

          {step === 1 && (
            <div className="space-y-3">
              <Label>{t("verif_doc_type")}</Label>
              <Select value={docType} onValueChange={(v) => setDocType(v as DocType)}>
                <SelectTrigger aria-label={t("verif_doc_type")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cni">{t("verif_doc_cni")}</SelectItem>
                  <SelectItem value="passport">{t("verif_doc_passport")}</SelectItem>
                  <SelectItem value="medical_license">
                    {t("verif_doc_medical_license")} {isDoctor && t("verif_recommended")}
                  </SelectItem>
                  <SelectItem value="business_license">
                    {t("verif_doc_business_license")}
                  </SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={() => setStep(2)} className="w-full">
                {t("common_continue")}
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <Label>{t("verif_front")}</Label>
              <FilePicker
                file={frontFile}
                onChange={setFrontFile}
                icon={<FileText />}
                label={t("verif_pick_photo")}
              />
              <Label>{t("verif_back_optional")}</Label>
              <FilePicker
                file={backFile}
                onChange={setBackFile}
                icon={<FileText />}
                label={t("verif_pick_photo")}
              />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(1)}>
                  {t("back")}
                </Button>
                <Button onClick={() => setStep(3)} disabled={!frontFile} className="flex-1">
                  {t("common_continue")}
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <Label>
                {t("verif_selfie")} {isDoctor && t("verif_required")}
              </Label>
              <p className="text-xs text-muted-foreground">{t("verif_selfie_hint")}</p>
              <SelfieCapture file={selfieFile} onChange={setSelfieFile} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(2)}>
                  {t("back")}
                </Button>
                <Button onClick={() => setStep(4)} disabled={!selfieFile} className="flex-1">
                  {t("common_continue")}
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="rounded-md bg-muted p-4 text-sm space-y-1">
                <div>
                  {t("verif_type_label")} <b>{codeLabel(t, "verif_doc_", docType)}</b>
                </div>
                <div>
                  {t("verif_front_label")} {frontFile?.name ?? "—"}
                </div>
                <div>
                  {t("verif_back_label")} {backFile?.name ?? "—"}
                </div>
                <div>
                  {t("verif_selfie_label")} {selfieFile?.name ?? "—"}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{t("verif_consent")}</p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(3)}>
                  {t("back")}
                </Button>
                <Button onClick={onSubmit} disabled={submitting} className="flex-1">
                  {submitting ? (
                    <Loader2 className="me-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="me-2 h-4 w-4" />
                  )}
                  {t("verif_send")}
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
      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => ref.current?.click()}
      >
        <span className="me-2 h-4 w-4">{icon}</span>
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
  const { t } = useI18n();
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
      toast.error(t("verif_camera_unavailable"));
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
    c.toBlob(
      (blob) => {
        if (!blob) return;
        const f = new File([blob], `selfie-${Date.now()}.jpg`, { type: "image/jpeg" });
        onChange(f);
        stop();
      },
      "image/jpeg",
      0.9,
    );
  };

  return (
    <div className="space-y-2">
      {!active && !file && (
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={start}>
            <Camera className="me-2 h-4 w-4" /> {t("verif_enable_camera")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="me-2 h-4 w-4" /> {t("common_import")}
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
              <Camera className="me-2 h-4 w-4" /> {t("tc_capture")}
            </Button>
            <Button type="button" variant="outline" onClick={stop}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
      {file && !active && (
        <div className="space-y-2">
          <img
            src={URL.createObjectURL(file)}
            alt={t("verif_selfie")}
            className="w-full rounded-md"
          />
          <Button type="button" variant="outline" onClick={() => onChange(null)}>
            {t("common_retake")}
          </Button>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
