import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
  PreJoin,
  ConnectionQualityIndicator,
  useLocalParticipant,
  useDataChannel,
  type LocalUserChoices,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import "@livekit/components-styles";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Camera,
  Copy,
  Loader2,
  Trash2,
  UserCheck,
  Images,
  StickyNote,
  User as UserIcon,
  ShieldCheck,
  UserPlus,
  Wallet,
  CheckCircle2,
  X,
  Captions,
  CalendarClock,
} from "lucide-react";
import {
  getTeleconsultationToken,
  endTeleconsultation,
  requestJoinTeleconsultation,
  listParticipants,
  admitParticipant,
  saveSnapshot,
  listSnapshots,
  deleteSnapshot,
  saveTeleconsultationNotes,
  getTeleconsultationDetail,
  acceptTeleconsultationConsent,
  listRescheduleRequests,
  respondToRescheduleRequest,
} from "@/lib/teleconsultations.functions";
import {
  setTeleconsultationPrice,
  requestTeleconsultationPayment,
  markTeleconsultationPaid,
  listTeleconsultationPayments,
} from "@/lib/teleconsultation-payments.functions";
import {
  createGuestInvite,
  listGuestInvites,
  revokeGuestInvite,
} from "@/lib/teleconsultation-guests.functions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { PayOnlineButtons } from "@/components/payments/PayOnlineButtons";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import {
  DoctorTools,
  SubtitlesOverlay,
  RescheduleRequestsButton,
} from "@/components/teleconsultation/RoomPanels";

export const Route = createFileRoute("/_authenticated/teleconsultation/$id")({
  component: TeleconsultationRoom,
});

function TeleconsultationRoom() {
  const { t } = useI18n();
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const getToken = useServerFn(getTeleconsultationToken);
  const endFn = useServerFn(endTeleconsultation);
  const requestJoin = useServerFn(requestJoinTeleconsultation);
  const acceptConsent = useServerFn(acceptTeleconsultationConsent);
  const detailFn = useServerFn(getTeleconsultationDetail);

  const [token, setToken] = useState<string | null>(null);
  const [wsUrl, setWsUrl] = useState<string | null>(null);
  const [role, setRole] = useState<"doctor" | "patient">("patient");
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [userChoices, setUserChoices] = useState<LocalUserChoices | null>(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentDone, setConsentDone] = useState(false);

  const { data: detail } = useQuery({
    queryKey: ["tc-detail", id],
    queryFn: () => detailFn({ data: { teleconsultationId: id } }),
  });

  useEffect(() => {
    if (detail?.teleconsultation?.consent_given_at) setConsentDone(true);
  }, [detail]);

  const tryConnect = async () => {
    setError(null);
    try {
      const r = await getToken({ data: { teleconsultationId: id } });
      setToken(r.token);
      setWsUrl(r.wsUrl);
      setRole(r.role as "doctor" | "patient");
      setWaiting(false);
    } catch (e: any) {
      const msg = e.message ?? t("error");
      if (msg.includes("admission") || msg.includes("rejoindre")) {
        setWaiting(true);
      } else {
        setError(msg);
      }
    }
  };

  useEffect(() => {
    tryConnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!waiting) return;
    const interval = setInterval(() => tryConnect(), 4000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  const handleRequestJoin = async () => {
    setJoining(true);
    try {
      const r = await requestJoin({ data: { teleconsultationId: id } });
      if (r.admitted) await tryConnect();
      else {
        setWaiting(true);
        toast.info(t("tc_waiting_admission"));
      }
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    } finally {
      setJoining(false);
    }
  };

  const handleAcceptConsent = async () => {
    try {
      await acceptConsent({ data: { teleconsultationId: id } });
      setConsentDone(true);
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  const copyInvite = () => {
    const url = `${window.location.origin}/teleconsultation/${id}`;
    navigator.clipboard.writeText(url);
    toast.success(t("link_copied"));
  };

  const handleEnd = async () => {
    try {
      await endFn({ data: { teleconsultationId: id } });
      toast.success(t("tc_ended_toast"));
      navigate({ to: "/teleconsultations" });
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  if (error) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-destructive">{error}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleRequestJoin} disabled={joining}>
            {t("tc_ask_to_join")}
          </Button>
          <Button onClick={() => navigate({ to: "/teleconsultations" })}>{t("back")}</Button>
        </div>
      </div>
    );
  }

  if (waiting) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <h2 className="text-xl font-semibold">{t("tc_waiting_room")}</h2>
        <p className="text-muted-foreground">{t("tc_doctor_will_admit")}</p>
      </div>
    );
  }

  if (!token || !wsUrl) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  // Consent screen (patient only, once)
  if (role === "patient" && !consentDone) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center p-4">
        <Card className="max-w-lg w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              {t("tc_consent_title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p>{t("tc_consent_intro")}</p>
            <ul className="list-disc ps-5 space-y-1 text-muted-foreground">
              <li>{t("tc_consent_remote")}</li>
              <li>{t("tc_consent_recording")}</li>
              <li>{t("tc_consent_data")}</li>
              <li>{t("tc_consent_stop")}</li>
            </ul>
            <label className="flex items-start gap-2 cursor-pointer pt-2">
              <Checkbox checked={consentChecked} onCheckedChange={(v) => setConsentChecked(!!v)} />
              <span>{t("tc_consent_accept")}</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => navigate({ to: "/teleconsultations" })}>
                {t("reject")}
              </Button>
              <Button disabled={!consentChecked} onClick={handleAcceptConsent}>
                {t("common_continue")}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Pre-join screen (cam/mic preview)
  if (!userChoices) {
    return (
      <div className="flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center gap-4">
        {role === "patient" &&
          detail?.teleconsultation?.payment_status === "pending" &&
          Number(detail.teleconsultation.price) > 0 && (
            <div className="w-full max-w-2xl rounded-lg border border-warning/40 bg-warning/10 p-4">
              <p className="mb-3 text-sm font-medium">
                {t("tc_payment_due")} {detail.teleconsultation.price}{" "}
                {detail.teleconsultation.currency ?? "DZD"}
              </p>
              <PayOnlineButtons
                amountCents={Math.round(Number(detail.teleconsultation.price) * 100)}
                currency={detail.teleconsultation.currency ?? "DZD"}
                teleconsultationId={id}
              />
            </div>
          )}
        <h1 className="text-xl font-semibold">{t("tc_check_devices")}</h1>
        <div className="w-full max-w-2xl rounded-lg overflow-hidden border bg-muted/30">
          <PreJoin
            defaults={{
              username: role === "doctor" ? t("doctor") : t("dash_patient"),
              videoEnabled: true,
              audioEnabled: true,
            }}
            onSubmit={(choices) => setUserChoices(choices)}
            data-lk-theme="default"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col gap-2">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-xl font-semibold flex items-center gap-2">
          {t("tc_single")}
          <Badge variant="outline">{role === "doctor" ? t("doctor") : t("dash_patient")}</Badge>
          {detail?.teleconsultation?.patient_name && (
            <span className="text-sm font-normal text-muted-foreground">
              · {detail.teleconsultation.patient_name}
            </span>
          )}
        </h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copyInvite}>
            <Copy className="h-3 w-3 me-1" /> {t("tc_copy_link")}
          </Button>
          {role === "doctor" && (
            <Button variant="destructive" size="sm" onClick={handleEnd}>
              {t("tc_end")}
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 relative rounded-lg overflow-hidden border">
        <LiveKitRoom
          token={token}
          serverUrl={wsUrl}
          connect
          video={userChoices.videoEnabled}
          audio={userChoices.audioEnabled}
          onDisconnected={() => {
            if (role !== "doctor") navigate({ to: "/teleconsultations" });
          }}
          data-lk-theme="default"
          style={{ height: "100%" }}
        >
          <DoctorTools
            id={id}
            role={role}
            patientId={detail?.teleconsultation?.patient_id ?? null}
            initialNotes={detail?.teleconsultation?.notes_live ?? ""}
          />
          <VideoConference />
          <RoomAudioRenderer />
        </LiveKitRoom>
      </div>
    </div>
  );
}

// ============ Lot 6 — Real-time subtitles (Web Speech + LiveKit DataChannel) ============

// ============ Lot 6 — Reschedule requests (doctor) ============
