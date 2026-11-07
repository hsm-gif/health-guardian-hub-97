import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Mic,
  Square,
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Stethoscope,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { formatDate } from "@/lib/format";
import {
  createScribeSession,
  transcribeAndAnalyze,
  applyScribeToVisit,
  getClinicalAiStatus,
} from "@/lib/scribe.functions";
import { useI18n, errorText } from "@/lib/i18n";
import { aiErrorMessage } from "@/lib/ai-errors";

type Session = {
  id: string;
  status: string;
  transcript: string | null;
  soap_subjective: string | null;
  soap_objective: string | null;
  soap_assessment: string | null;
  soap_plan: string | null;
  icd10_codes: any;
  duration_seconds: number | null;
  error_message: string | null;
  applied_to_visit: boolean;
  created_at: string;
};

export function ScribeTab({ patientId, doctorId }: { patientId: string; doctorId: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const createFn = useServerFn(createScribeSession);
  const analyzeFn = useServerFn(transcribeAndAnalyze);
  const applyFn = useServerFn(applyScribeToVisit);
  const aiStatusFn = useServerFn(getClinicalAiStatus);
  const { data: aiStatus } = useQuery({
    queryKey: ["clinical-ai-status", patientId],
    queryFn: () => aiStatusFn({ data: { patientId } }),
  });
  const aiDisabled = !!aiStatus?.refusal;
  // Consent is asked again for every recording.
  const [consent, setConsent] = useState(false);

  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startTsRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const { data: sessions } = useQuery({
    queryKey: ["scribe-sessions", patientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("scribe_sessions")
        .select(
          "id, status, transcript, soap_subjective, soap_objective, soap_assessment, soap_plan, icd10_codes, duration_seconds, error_message, applied_to_visit, created_at",
        )
        .eq("patient_id", patientId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Session[];
    },
    refetchInterval: processingId ? 3000 : false,
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
        recorderRef.current.stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startRecording = async () => {
    if (!consent || aiDisabled) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        const duration = Math.round((Date.now() - startTsRef.current) / 1000);
        await handleUploadAndAnalyze(blob, mime, duration);
      };
      rec.start();
      recorderRef.current = rec;
      startTsRef.current = Date.now();
      setElapsed(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setElapsed(Math.round((Date.now() - startTsRef.current) / 1000));
      }, 1000);
    } catch (e: any) {
      toast.error(t("scribe_mic_error") + (e.message ?? ""));
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
  };

  const handleUploadAndAnalyze = async (blob: Blob, mime: string, duration: number) => {
    try {
      const { id: sessionId } = await createFn({ data: { patientId, consent: true } });
      setProcessingId(sessionId);
      const ext = mime.includes("webm") ? "webm" : mime.includes("mp4") ? "m4a" : "wav";
      const path = `scribe/${doctorId}/${sessionId}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("medical-files")
        .upload(path, blob, { contentType: mime, upsert: true });
      if (upErr) throw new Error(upErr.message);

      toast.info(t("scribe_analysing"));
      qc.invalidateQueries({ queryKey: ["scribe-sessions", patientId] });

      await analyzeFn({
        data: { sessionId, audioPath: path, mimeType: mime, durationSeconds: duration },
      });
      toast.success(t("scribe_soap_ready"));
      qc.invalidateQueries({ queryKey: ["scribe-sessions", patientId] });
    } catch (e: any) {
      toast.error(aiErrorMessage(t, e.message));
      qc.invalidateQueries({ queryKey: ["scribe-sessions", patientId] });
    } finally {
      setProcessingId(null);
      setConsent(false);
    }
  };

  const handleApply = async (sessionId: string) => {
    try {
      await applyFn({ data: { sessionId, createNewVisit: true } });
      toast.success(t("scribe_applied"));
      qc.invalidateQueries({ queryKey: ["scribe-sessions", patientId] });
      qc.invalidateQueries({ queryKey: ["visits", patientId] });
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  const handleDelete = async (sessionId: string) => {
    if (!confirm(t("scribe_confirm_delete"))) return;
    const { error } = await supabase.from("scribe_sessions").delete().eq("id", sessionId);
    if (error) toast.error(error.message);
    else qc.invalidateQueries({ queryKey: ["scribe-sessions", patientId] });
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <h3 className="font-semibold">{t("scribe_title")}</h3>
              <Badge variant="secondary">Gemini 2.5 Pro</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{t("scribe_desc")}</p>
          </div>
          {!recording ? (
            <Button
              onClick={startRecording}
              disabled={!!processingId || !consent || aiDisabled}
              size="lg"
            >
              <Mic className="h-5 w-5" />
              {t("common_start_action")}
            </Button>
          ) : (
            <Button onClick={stopRecording} variant="destructive" size="lg">
              <Square className="h-5 w-5" />
              {t("scribe_stop")} ({formatDuration(elapsed)})
            </Button>
          )}
        </div>
        {aiDisabled ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <AlertTriangle className="h-4 w-4" />
            {aiErrorMessage(t, aiStatus?.refusal)}
          </p>
        ) : (
          !recording &&
          !processingId && (
            <label className="mt-3 flex items-start gap-2 text-sm">
              <Checkbox
                checked={consent}
                onCheckedChange={(v) => setConsent(v === true)}
                className="mt-0.5"
              />
              <span>{t("scribe_consent")}</span>
            </label>
          )
        )}
        {recording && (
          <div className="mt-3 flex items-center gap-2 text-sm text-destructive">
            <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-destructive" />
            {t("msg_recording")}
          </div>
        )}
        {processingId && !recording && (
          <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("scribe_uploading")}
          </div>
        )}
      </Card>

      {sessions?.map((s) => (
        <SessionCard
          key={s.id}
          session={s}
          onApply={() => handleApply(s.id)}
          onDelete={() => handleDelete(s.id)}
        />
      ))}
      {sessions?.length === 0 && (
        <p className="text-center text-sm text-muted-foreground">{t("scribe_none")}</p>
      )}
    </div>
  );
}

function SessionCard({
  session,
  onApply,
  onDelete,
}: {
  session: Session;
  onApply: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const [showTranscript, setShowTranscript] = useState(false);
  const icd = Array.isArray(session.icd10_codes) ? session.icd10_codes : [];

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <StatusBadge status={session.status} applied={session.applied_to_visit} />
          <span className="text-sm text-muted-foreground">
            {formatDate(session.created_at)}
            {session.duration_seconds ? ` • ${formatDuration(session.duration_seconds)}` : ""}
          </span>
        </div>
        <div className="flex gap-2">
          {session.status === "ready" && !session.applied_to_visit && (
            <Button size="sm" onClick={onApply}>
              <Stethoscope className="h-4 w-4" /> {t("scribe_apply")}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={onDelete}>
            {t("delete")}
          </Button>
        </div>
      </div>

      {session.status === "error" && session.error_message && (
        <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 mt-0.5" />
          <span>{session.error_message}</span>
        </div>
      )}

      {session.status === "ready" || session.status === "applied" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <SoapBlock label={t("scribe_s")} value={session.soap_subjective} />
            <SoapBlock label={t("scribe_o")} value={session.soap_objective} />
            <SoapBlock label={t("scribe_a")} value={session.soap_assessment} />
            <SoapBlock label={t("scribe_p")} value={session.soap_plan} />
          </div>
          {icd.length > 0 && (
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1">{t("scribe_icd")}</p>
              <div className="flex flex-wrap gap-1.5">
                {icd.map((c: any, i: number) => (
                  <Badge key={i} variant="outline">
                    <span className="font-mono">{c.code}</span>
                    <span className="ms-1 text-muted-foreground">— {c.label}</span>
                  </Badge>
                ))}
              </div>
            </div>
          )}
          {session.transcript && (
            <div>
              <Button
                variant="link"
                size="sm"
                className="px-0"
                onClick={() => setShowTranscript((v) => !v)}
              >
                <FileText className="h-4 w-4" />
                {showTranscript ? t("scribe_hide_transcript") : t("scribe_show_transcript")}
              </Button>
              {showTranscript && (
                <Textarea
                  aria-label={t("a11y_transcript")}
                  readOnly
                  value={session.transcript}
                  className="mt-2 min-h-[160px] text-sm font-mono"
                />
              )}
            </div>
          )}
        </>
      ) : null}
    </Card>
  );
}

function SoapBlock({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="rounded-md border bg-muted/30 p-3">
      <p className="text-xs font-semibold text-primary mb-1">{label}</p>
      <p className="text-sm whitespace-pre-wrap">
        {value || <span className="text-muted-foreground italic">—</span>}
      </p>
    </div>
  );
}

function StatusBadge({ status, applied }: { status: string; applied: boolean }) {
  const { t } = useI18n();
  if (applied) {
    return (
      <Badge variant="default" className="gap-1">
        <CheckCircle2 className="h-3 w-3" /> {t("scribe_applied_badge")}
      </Badge>
    );
  }
  const map: Record<string, { label: string; variant: any }> = {
    recording: { label: t("scribe_recording"), variant: "secondary" },
    processing: { label: t("scribe_ai"), variant: "secondary" },
    ready: { label: t("scribe_ready"), variant: "default" },
    error: { label: t("error"), variant: "destructive" },
    applied: { label: t("scribe_applied_badge"), variant: "default" },
  };
  const m = map[status] ?? { label: status, variant: "secondary" };
  return <Badge variant={m.variant}>{m.label}</Badge>;
}

function formatDuration(s: number) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
