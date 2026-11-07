import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ConnectionQualityIndicator,
  useLocalParticipant,
  useDataChannel,
} from "@livekit/components-react";
import { Track } from "livekit-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
  UserPlus,
  Wallet,
  CheckCircle2,
  X,
  Captions,
  CalendarClock,
} from "lucide-react";
import {
  listParticipants,
  admitParticipant,
  saveSnapshot,
  listSnapshots,
  deleteSnapshot,
  saveTeleconsultationNotes,
  getTeleconsultationDetail,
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
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";
import { PaymentPanel } from "@/components/teleconsultation/PaymentPanel";
import { GuestInvitePanel } from "@/components/teleconsultation/GuestInvitePanel";

type Caption = { name: string; text: string; ts: number };

export function DoctorTools({
  id,
  role,
  patientId,
  initialNotes,
}: {
  id: string;
  role: "doctor" | "patient";
  patientId: string | null;
  initialNotes: string;
}) {
  const { lang, t } = useI18n();
  const { localParticipant } = useLocalParticipant();
  const saveFn = useServerFn(saveSnapshot);
  const listFn = useServerFn(listSnapshots);
  const deleteFn = useServerFn(deleteSnapshot);
  const saveNotesFn = useServerFn(saveTeleconsultationNotes);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [notes, setNotes] = useState(initialNotes);
  const [capturing, setCapturing] = useState(false);
  const notesTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const participantsListFn = useServerFn(listParticipants);
  const admitFn = useServerFn(admitParticipant);

  const { data: participants, refetch: refetchParticipants } = useQuery({
    queryKey: ["tc-participants", id],
    queryFn: () => participantsListFn({ data: { teleconsultationId: id } }),
    refetchInterval: 4000,
    enabled: role === "doctor",
  });
  const pending = (participants?.items ?? []).filter((p) => !p.admitted && p.role !== "doctor");

  const { data: snapshots, refetch: refetchSnapshots } = useQuery({
    queryKey: ["tc-snapshots", id],
    queryFn: () => listFn({ data: { teleconsultationId: id } }),
    enabled: galleryOpen,
  });

  // Autosave live notes (debounced 1.5s)
  useEffect(() => {
    if (role !== "doctor") return;
    if (notes === initialNotes) return;
    if (notesTimer.current) clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => {
      saveNotesFn({ data: { teleconsultationId: id, notes } }).catch(() => {});
    }, 1500);
    return () => {
      if (notesTimer.current) clearTimeout(notesTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notes, role]);

  const handleCapture = async () => {
    const pub = localParticipant.getTrackPublication(Track.Source.Camera);
    const track = pub?.videoTrack?.mediaStreamTrack;
    if (!track) {
      toast.error(t("tc_camera_unavailable"));
      return;
    }
    setCapturing(true);
    try {
      const stream = new MediaStream([track]);
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      await new Promise((r) => setTimeout(r, 100));
      const settings = track.getSettings();
      const w = settings.width ?? video.videoWidth ?? 1280;
      const h = settings.height ?? video.videoHeight ?? 720;
      const max = 1280;
      const scale = Math.min(1, max / Math.max(w, h));
      const cw = Math.round(w * scale);
      const ch = Math.round(h * scale);
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas error");
      ctx.drawImage(video, 0, 0, cw, ch);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      video.pause();

      await saveFn({ data: { teleconsultationId: id, dataUrl } });
      toast.success(t("tc_photo_captured"));
      if (galleryOpen) refetchSnapshots();
    } catch (e) {
      toast.error(errorText(e, t, "tc_capture_error"));
    } finally {
      setCapturing(false);
    }
  };

  // Connection quality (visible for everyone)
  const qualityBadge = (
    <div className="absolute left-4 top-4 z-10 flex items-center gap-1 rounded-md bg-background/80 backdrop-blur px-2 py-1 text-xs border">
      <ConnectionQualityIndicator />
      <span className="text-muted-foreground">{t("tc_quality")}</span>
    </div>
  );

  if (role !== "doctor") {
    return (
      <>
        {qualityBadge}
        <SubtitlesOverlay />
      </>
    );
  }

  return (
    <>
      {qualityBadge}
      <SubtitlesOverlay />

      {pending.length > 0 && (
        <Card className="m-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              {fmt(t("tc_waiting_room_n"), { n: pending.length })}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {pending.map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant="outline"
                onClick={async () => {
                  await admitFn({
                    data: { teleconsultationId: id, userId: p.user_id },
                  });
                  toast.success(t("tc_admitted"));
                  refetchParticipants();
                }}
              >
                <UserCheck className="h-3 w-3 me-1" />
                {t("tc_admit")} {p.user_id.slice(0, 6)}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="absolute right-4 top-20 z-10 flex flex-col gap-2">
        <Button size="sm" onClick={handleCapture} disabled={capturing}>
          <Camera className="h-3 w-3 me-1" />
          {capturing ? "..." : t("tc_capture")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setGalleryOpen(true)}>
          <Images className="h-3 w-3 me-1" /> {t("tc_gallery")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setNotesOpen(true)}>
          <StickyNote className="h-3 w-3 me-1" /> {t("notes")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)}>
          <UserPlus className="h-3 w-3 me-1" /> {t("common_invite")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setPaymentOpen(true)}>
          <Wallet className="h-3 w-3 me-1" /> {t("common_payment")}
        </Button>
        <RescheduleRequestsButton teleconsultationId={id} />
        {patientId && (
          <Button size="sm" variant="outline" asChild>
            <Link to="/patients/$id" params={{ id: patientId }} target="_blank">
              <UserIcon className="h-3 w-3 me-1" /> {t("common_record")}
            </Link>
          </Button>
        )}
      </div>

      <GuestInvitePanel teleconsultationId={id} open={inviteOpen} onOpenChange={setInviteOpen} />

      <PaymentPanel teleconsultationId={id} open={paymentOpen} onOpenChange={setPaymentOpen} />

      {/* Notes panel */}
      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <StickyNote className="h-4 w-4" /> {t("tc_notes_auto")}
            </DialogTitle>
          </DialogHeader>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={14}
            placeholder={t("tc_notes_placeholder")}
            className="font-mono text-sm"
          />
          <p className="text-xs text-muted-foreground">{t("tc_notes_autosave")}</p>
        </DialogContent>
      </Dialog>

      {/* Snapshots gallery */}
      <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {fmt(t("tc_session_photos_n"), { n: snapshots?.items.length ?? 0 })}
            </DialogTitle>
          </DialogHeader>
          {snapshots?.items.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">{t("tc_no_photos")}</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {snapshots?.items.map((s) => (
                <div key={s.id} className="relative group">
                  {s.url && (
                    <img
                      src={s.url}
                      alt={s.caption ?? "snapshot"}
                      className="w-full h-40 object-cover rounded border"
                    />
                  )}
                  <div className="text-xs text-muted-foreground mt-1">
                    {formatDateTime(s.created_at, lang)}
                  </div>
                  <Button
                    size="icon"
                    variant="destructive"
                    className="absolute top-1 right-1 h-7 w-7 opacity-0 group-hover:opacity-100"
                    onClick={async () => {
                      await deleteFn({ data: { snapshotId: s.id } });
                      refetchSnapshots();
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SubtitlesOverlay() {
  const { t } = useI18n();
  const { localParticipant } = useLocalParticipant();
  const [enabled, setEnabled] = useState(false);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const recRef = useRef<any>(null);

  const { send } = useDataChannel("subtitles", (msg) => {
    try {
      const txt = new TextDecoder().decode(msg.payload);
      const parsed = JSON.parse(txt);
      if (parsed?.text && parsed?.name) {
        setCaptions((c) => [
          ...c.slice(-4),
          {
            name: String(parsed.name).slice(0, 60),
            text: String(parsed.text).slice(0, 240),
            ts: Date.now(),
          },
        ]);
      }
    } catch {
      /* ignore */
    }
  });

  // Web Speech API recognition
  useEffect(() => {
    if (!enabled) return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error(t("tc_subtitles_unsupported"));
      setEnabled(false);
      return;
    }
    const rec = new SR();
    recRef.current = rec;
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = navigator.language || "fr-FR";
    rec.onresult = (e: any) => {
      const last = e.results[e.results.length - 1];
      if (!last?.isFinal) return;
      const text = String(last[0]?.transcript ?? "").trim();
      if (!text) return;
      const myName =
        localParticipant?.name ||
        localParticipant?.identity?.slice(0, 8) ||
        t("common_participant");
      const payload = JSON.stringify({ name: myName, text });
      try {
        send?.(new TextEncoder().encode(payload), { reliable: true } as never);
      } catch {
        /* ignore send error */
      }
      setCaptions((c) => [...c.slice(-4), { name: t("common_you"), text, ts: Date.now() }]);
    };
    rec.onerror = () => {};
    rec.onend = () => {
      // Auto-restart while toggle stays on
      if (enabled) {
        try {
          rec.start();
        } catch {
          /* ignore */
        }
      }
    };
    try {
      rec.start();
    } catch {
      /* ignore */
    }
    return () => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
      recRef.current = null;
    };
  }, [enabled, send, localParticipant]);

  // Expire old captions
  useEffect(() => {
    const t = setInterval(() => {
      setCaptions((c) => c.filter((x) => Date.now() - x.ts < 8000));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <>
      <Button
        size="sm"
        variant={enabled ? "default" : "outline"}
        className="absolute left-4 top-14 z-10"
        onClick={() => setEnabled((v) => !v)}
      >
        <Captions className="h-3 w-3 me-1" />
        {t("tc_captions")} {enabled ? t("ui_on") : t("ui_off")}
      </Button>
      {captions.length > 0 && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10 w-[min(90%,720px)] space-y-1 pointer-events-none">
          {captions.slice(-3).map((c, i) => (
            <div
              key={`${c.ts}-${i}`}
              className="rounded-md bg-background/90 backdrop-blur px-3 py-1.5 text-sm border shadow"
            >
              <span className="font-medium me-2">{c.name}:</span>
              {c.text}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function RescheduleRequestsButton({ teleconsultationId }: { teleconsultationId: string }) {
  const { lang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const listFn = useServerFn(listRescheduleRequests);
  const respondFn = useServerFn(respondToRescheduleRequest);
  const { data, refetch } = useQuery({
    queryKey: ["tc-reschedule-requests", teleconsultationId],
    queryFn: () => listFn({ data: { teleconsultationId } }),
    refetchInterval: 10000,
  });
  const items = data?.items ?? [];
  const pending = items.filter((r) => r.status === "pending");

  const handle = async (id: string, accept: boolean) => {
    try {
      await respondFn({ data: { requestId: id, accept } });
      toast.success(accept ? t("tc_slot_accepted") : t("tc_request_refused"));
      refetch();
    } catch (e) {
      toast.error(errorText(e, t, "error"));
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant={pending.length > 0 ? "default" : "outline"}
        onClick={() => setOpen(true)}
      >
        <CalendarClock className="h-3 w-3 me-1" />
        {t("tc_resched_short")}
        {pending.length > 0 && (
          <Badge variant="secondary" className="ms-1 h-4 px-1 text-[10px]">
            {pending.length}
          </Badge>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" /> {t("tc_resched_requests")}
            </DialogTitle>
          </DialogHeader>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">{t("tc_resched_none")}</p>
          ) : (
            <div className="space-y-2">
              {items.map((r) => (
                <div
                  key={r.id}
                  className="rounded-md border p-3 flex items-start justify-between gap-3"
                >
                  <div className="text-sm">
                    <div className="font-medium">{formatDateTime(r.proposed_at, lang)}</div>
                    {r.note && <div className="text-xs text-muted-foreground mt-1">{r.note}</div>}
                    <Badge variant="outline" className="mt-2 text-[10px]">
                      {r.status}
                    </Badge>
                  </div>
                  {r.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" onClick={() => handle(r.id, true)}>
                        <CheckCircle2 className="h-3 w-3 me-1" /> {t("common_accept")}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handle(r.id, false)}>
                        <X className="h-3 w-3 me-1" /> {t("reject")}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
