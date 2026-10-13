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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  createGuestInvite,
  listGuestInvites,
  revokeGuestInvite,
  setTeleconsultationPrice,
  requestTeleconsultationPayment,
  markTeleconsultationPaid,
  listTeleconsultationPayments,
  listRescheduleRequests,
  respondToRescheduleRequest,
} from "@/lib/teleconsultations.functions";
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
export const Route = createFileRoute("/_authenticated/teleconsultation/$id")({
  component: TeleconsultationRoom,
});

function TeleconsultationRoom() {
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
      const msg = e.message ?? "Erreur";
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
        toast.info("En attente d'admission par le médecin");
      }
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    } finally {
      setJoining(false);
    }
  };

  const handleAcceptConsent = async () => {
    try {
      await acceptConsent({ data: { teleconsultationId: id } });
      setConsentDone(true);
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  };

  const copyInvite = () => {
    const url = `${window.location.origin}/teleconsultation/${id}`;
    navigator.clipboard.writeText(url);
    toast.success("Lien copié");
  };

  const handleEnd = async () => {
    try {
      await endFn({ data: { teleconsultationId: id } });
      toast.success("Téléconsultation terminée");
      navigate({ to: "/teleconsultations" });
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  };

  if (error) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <p className="text-destructive">{error}</p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleRequestJoin} disabled={joining}>
            Demander à rejoindre
          </Button>
          <Button onClick={() => navigate({ to: "/teleconsultations" })}>
            Retour
          </Button>
        </div>
      </div>
    );
  }

  if (waiting) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <h2 className="text-xl font-semibold">Salle d'attente</h2>
        <p className="text-muted-foreground">
          Le médecin va vous admettre dans la consultation.
        </p>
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
              Consentement de téléconsultation
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p>
              En rejoignant cette téléconsultation, vous reconnaissez :
            </p>
            <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
              <li>Avoir été informé(e) du caractère médical à distance de la consultation.</li>
              <li>
                Que la session peut être enregistrée par le médecin uniquement à des fins
                médicales, avec une bannière affichée le cas échéant.
              </li>
              <li>
                Que vos données sont traitées conformément au RGPD et conservées dans votre
                dossier médical.
              </li>
              <li>
                Pouvoir interrompre la consultation à tout moment.
              </li>
            </ul>
            <label className="flex items-start gap-2 cursor-pointer pt-2">
              <Checkbox
                checked={consentChecked}
                onCheckedChange={(v) => setConsentChecked(!!v)}
              />
              <span>J'accepte les conditions ci-dessus et je donne mon consentement.</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => navigate({ to: "/teleconsultations" })}
              >
                Refuser
              </Button>
              <Button disabled={!consentChecked} onClick={handleAcceptConsent}>
                Continuer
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
                Paiement demandé : {detail.teleconsultation.price}{" "}
                {detail.teleconsultation.currency ?? "DZD"}
              </p>
              <PayOnlineButtons
                amountCents={Math.round(Number(detail.teleconsultation.price) * 100)}
                currency={detail.teleconsultation.currency ?? "DZD"}
                teleconsultationId={id}
              />
            </div>
          )}
        <h1 className="text-xl font-semibold">Vérifiez votre caméra et micro</h1>
        <div className="w-full max-w-2xl rounded-lg overflow-hidden border bg-muted/30">
          <PreJoin
            defaults={{
              username: role === "doctor" ? "Médecin" : "Patient",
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
          Téléconsultation
          <Badge variant="outline">
            {role === "doctor" ? "Médecin" : "Patient"}
          </Badge>
          {detail?.teleconsultation?.patient_name && (
            <span className="text-sm font-normal text-muted-foreground">
              · {detail.teleconsultation.patient_name}
            </span>
          )}
        </h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copyInvite}>
            <Copy className="h-3 w-3 mr-1" /> Copier le lien
          </Button>
          {role === "doctor" && (
            <Button variant="destructive" size="sm" onClick={handleEnd}>
              Terminer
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

function DoctorTools({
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
  const pending = (participants?.items ?? []).filter(
    (p: any) => !p.admitted && p.role !== "doctor",
  );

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
      toast.error("Caméra indisponible");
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
      toast.success("Photo capturée");
      if (galleryOpen) refetchSnapshots();
    } catch (e: any) {
      toast.error(e.message ?? "Erreur capture");
    } finally {
      setCapturing(false);
    }
  };

  // Connection quality (visible for everyone)
  const qualityBadge = (
    <div className="absolute left-4 top-4 z-10 flex items-center gap-1 rounded-md bg-background/80 backdrop-blur px-2 py-1 text-xs border">
      <ConnectionQualityIndicator />
      <span className="text-muted-foreground">Qualité</span>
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
              Salle d'attente ({pending.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {pending.map((p: any) => (
              <Button
                key={p.id}
                size="sm"
                variant="outline"
                onClick={async () => {
                  await admitFn({
                    data: { teleconsultationId: id, userId: p.user_id },
                  });
                  toast.success("Admis");
                  refetchParticipants();
                }}
              >
                <UserCheck className="h-3 w-3 mr-1" />
                Admettre {p.user_id.slice(0, 6)}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="absolute right-4 top-20 z-10 flex flex-col gap-2">
        <Button size="sm" onClick={handleCapture} disabled={capturing}>
          <Camera className="h-3 w-3 mr-1" />
          {capturing ? "..." : "Capturer"}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setGalleryOpen(true)}
        >
          <Images className="h-3 w-3 mr-1" /> Galerie
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setNotesOpen(true)}
        >
          <StickyNote className="h-3 w-3 mr-1" /> Notes
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setInviteOpen(true)}
        >
          <UserPlus className="h-3 w-3 mr-1" /> Inviter
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setPaymentOpen(true)}
        >
          <Wallet className="h-3 w-3 mr-1" /> Paiement
        </Button>
        <RescheduleRequestsButton teleconsultationId={id} />
        {patientId && (
          <Button size="sm" variant="outline" asChild>
            <Link to="/patients/$id" params={{ id: patientId }} target="_blank">
              <UserIcon className="h-3 w-3 mr-1" /> Dossier
            </Link>
          </Button>
        )}
      </div>

      <GuestInvitePanel
        teleconsultationId={id}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />

      <PaymentPanel
        teleconsultationId={id}
        open={paymentOpen}
        onOpenChange={setPaymentOpen}
      />


      {/* Notes panel */}
      <Dialog open={notesOpen} onOpenChange={setNotesOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <StickyNote className="h-4 w-4" /> Notes médicales (auto-enregistrées)
            </DialogTitle>
          </DialogHeader>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={14}
            placeholder="Observations, diagnostic, prescription envisagée…"
            className="font-mono text-sm"
          />
          <p className="text-xs text-muted-foreground">
            Sauvegarde automatique 1,5 s après la dernière frappe.
          </p>
        </DialogContent>
      </Dialog>

      {/* Snapshots gallery */}
      <Dialog open={galleryOpen} onOpenChange={setGalleryOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Photos de la session ({snapshots?.items.length ?? 0})
            </DialogTitle>
          </DialogHeader>
          {snapshots?.items.length === 0 ? (
            <p className="text-sm text-muted-foreground py-8 text-center">
              Aucune photo capturée pour cette session.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {snapshots?.items.map((s: any) => (
                <div key={s.id} className="relative group">
                  {s.url && (
                    <img
                      src={s.url}
                      alt={s.caption ?? "snapshot"}
                      className="w-full h-40 object-cover rounded border"
                    />
                  )}
                  <div className="text-xs text-muted-foreground mt-1">
                    {new Date(s.created_at).toLocaleString("fr-FR")}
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

function GuestInvitePanel({
  teleconsultationId,
  open,
  onOpenChange,
}: {
  teleconsultationId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const createFn = useServerFn(createGuestInvite);
  const listFn = useServerFn(listGuestInvites);
  const revokeFn = useServerFn(revokeGuestInvite);

  const [guestName, setGuestName] = useState("");
  const [guestRole, setGuestRole] = useState<
    "family" | "translator" | "second_opinion" | "other"
  >("family");
  const [ttlHours, setTtlHours] = useState(2);
  const [creating, setCreating] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ["tc-guest-invites", teleconsultationId],
    queryFn: () => listFn({ data: { teleconsultationId } }),
    enabled: open,
  });

  const invites = (data?.invites ?? []) as Array<{
    id: string;
    token: string;
    guest_name: string;
    guest_role: string;
    expires_at: string;
    revoked_at: string | null;
    used_at: string | null;
  }>;

  const handleCreate = async () => {
    if (!guestName.trim()) return;
    setCreating(true);
    try {
      await createFn({
        data: {
          teleconsultationId,
          guestName: guestName.trim(),
          guestRole,
          ttlHours,
        },
      });
      setGuestName("");
      toast.success("Invitation créée");
      refetch();
    } catch (e) {
      toast.error((e as Error).message ?? "Erreur");
    } finally {
      setCreating(false);
    }
  };

  const copy = (token: string) => {
    const url = `${window.location.origin}/g/${token}`;
    navigator.clipboard.writeText(url);
    toast.success("Lien copié");
  };

  const handleRevoke = async (inviteId: string) => {
    await revokeFn({ data: { inviteId } });
    toast.success("Invitation révoquée");
    refetch();
  };

  const statusOf = (i: { revoked_at: string | null; used_at: string | null; expires_at: string }) => {
    if (i.revoked_at) return { label: "Révoqué", variant: "destructive" as const };
    if (new Date(i.expires_at).getTime() < Date.now())
      return { label: "Expiré", variant: "secondary" as const };
    if (i.used_at) return { label: "Utilisé", variant: "default" as const };
    return { label: "Actif", variant: "default" as const };
  };

  const roleLabel: Record<string, string> = {
    family: "Proche / Famille",
    translator: "Traducteur",
    second_opinion: "Second avis",
    other: "Autre",
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" /> Inviter un participant
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 border-b pb-4">
          <div className="space-y-2">
            <Label htmlFor="guest-name">Nom de l'invité</Label>
            <Input
              id="guest-name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Ex. Mme Dupont"
              maxLength={120}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Rôle</Label>
              <Select value={guestRole} onValueChange={(v) => setGuestRole(v as typeof guestRole)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="family">Proche / Famille</SelectItem>
                  <SelectItem value="translator">Traducteur</SelectItem>
                  <SelectItem value="second_opinion">Second avis (confrère)</SelectItem>
                  <SelectItem value="other">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ttl">Validité (heures)</Label>
              <Input
                id="ttl"
                type="number"
                min={1}
                max={48}
                value={ttlHours}
                onChange={(e) =>
                  setTtlHours(Math.max(1, Math.min(48, Number(e.target.value) || 2)))
                }
              />
            </div>
          </div>
          <Button
            onClick={handleCreate}
            disabled={creating || !guestName.trim()}
            className="w-full"
          >
            {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Générer un lien d'invitation
          </Button>
          <p className="text-xs text-muted-foreground">
            L'invité rejoint via un lien unique — sans création de compte.
          </p>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {invites.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Aucune invitation pour cette séance.
            </p>
          ) : (
            invites.map((i) => {
              const s = statusOf(i);
              return (
                <div
                  key={i.id}
                  className="flex items-center gap-2 rounded-md border p-2 text-sm"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{i.guest_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {roleLabel[i.guest_role] ?? i.guest_role} · expire le{" "}
                      {new Date(i.expires_at).toLocaleString("fr-FR")}
                    </div>
                  </div>
                  <Badge variant={s.variant}>{s.label}</Badge>
                  {s.label === "Actif" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => copy(i.token)}>
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleRevoke(i.id)}>
                        <X className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentPanel({
  teleconsultationId,
  open,
  onOpenChange,
}: {
  teleconsultationId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const detailFn = useServerFn(getTeleconsultationDetail);
  const setPriceFn = useServerFn(setTeleconsultationPrice);
  const requestPayFn = useServerFn(requestTeleconsultationPayment);
  const markPaidFn = useServerFn(markTeleconsultationPaid);
  const listPayFn = useServerFn(listTeleconsultationPayments);

  const { data: detail, refetch: refetchDetail } = useQuery({
    queryKey: ["tc-detail-pay", teleconsultationId],
    queryFn: () => detailFn({ data: { teleconsultationId } }),
    enabled: open,
  });
  const { data: txData, refetch: refetchTx } = useQuery({
    queryKey: ["tc-payments", teleconsultationId],
    queryFn: () => listPayFn({ data: { teleconsultationId } }),
    enabled: open,
  });

  const tc = detail?.teleconsultation as
    | { price: number | null; currency: string | null; payment_status: string | null }
    | undefined;
  const transactions = (txData?.transactions ?? []) as Array<{
    id: string;
    provider_code: string;
    amount_cents: number;
    currency: string;
    status: string;
    created_at: string;
  }>;

  const [price, setPrice] = useState<string>("");
  const [currency, setCurrency] = useState<string>("DZD");
  const [provider, setProvider] = useState<"chargily" | "satim_cib" | "edahabia" | "stripe">("chargily");
  const [saving, setSaving] = useState(false);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (tc) {
      setPrice(tc.price ? String(tc.price) : "");
      if (tc.currency) setCurrency(tc.currency);
    }
  }, [tc]);

  const saveSetPrice = async () => {
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0) {
      toast.error("Tarif invalide");
      return;
    }
    setSaving(true);
    try {
      await setPriceFn({
        data: { teleconsultationId, price: p, currency: currency.toUpperCase() },
      });
      toast.success("Tarif enregistré");
      refetchDetail();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const requestPay = async () => {
    setRequesting(true);
    try {
      await requestPayFn({
        data: { teleconsultationId, providerCode: provider },
      });
      toast.success("Demande de paiement envoyée");
      refetchDetail();
      refetchTx();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setRequesting(false);
    }
  };

  const markPaid = async () => {
    try {
      await markPaidFn({ data: { teleconsultationId } });
      toast.success("Paiement confirmé");
      refetchDetail();
      refetchTx();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const statusBadge = (s: string | null) => {
    if (s === "paid") return <Badge className="bg-success text-success-foreground hover:bg-success">Payé</Badge>;
    if (s === "pending") return <Badge variant="secondary">En attente</Badge>;
    if (s === "failed") return <Badge variant="destructive">Échec</Badge>;
    return <Badge variant="outline">Non défini</Badge>;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4" /> Paiement de la téléconsultation
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Statut :</span>
          {statusBadge(tc?.payment_status ?? null)}
          {tc?.price ? (
            <span className="ml-auto font-medium">
              {tc.price} {tc.currency ?? "DZD"}
            </span>
          ) : null}
        </div>

        <div className="space-y-3 border-y py-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label htmlFor="tc-price">Tarif</Label>
              <Input
                id="tc-price"
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tc-cur">Devise</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger id="tc-cur">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DZD">DZD</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="USD">USD</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={saveSetPrice} disabled={saving} variant="outline" className="w-full">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enregistrer le tarif
          </Button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label>Méthode de paiement</Label>
              <Select value={provider} onValueChange={(v) => setProvider(v as typeof provider)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="chargily">Chargily — Edahabia / CIB</SelectItem>
                  <SelectItem value="satim_cib">SATIM — Carte CIB</SelectItem>
                  <SelectItem value="edahabia">Edahabia</SelectItem>
                  <SelectItem value="stripe">Stripe (international)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button
                onClick={requestPay}
                disabled={requesting || !tc?.price}
                className="w-full"
              >
                {requesting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Demander
              </Button>
            </div>
          </div>
          <Button
            onClick={markPaid}
            variant="outline"
            className="w-full"
            disabled={tc?.payment_status === "paid"}
          >
            <CheckCircle2 className="mr-2 h-4 w-4" />
            Marquer comme payé
          </Button>
        </div>

        {transactions.length > 0 && (
          <div className="space-y-2 max-h-48 overflow-y-auto border-t pt-3">
            <p className="text-xs font-medium text-muted-foreground">Transactions</p>
            {transactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-md border p-2 text-xs"
              >
                <div>
                  <div className="font-medium">
                    {(t.amount_cents / 100).toFixed(2)} {t.currency}
                  </div>
                  <div className="text-muted-foreground">
                    {t.provider_code} · {new Date(t.created_at).toLocaleString("fr-FR")}
                  </div>
                </div>
                <Badge
                  variant={
                    t.status === "succeeded"
                      ? "default"
                      : t.status === "pending"
                        ? "secondary"
                        : "destructive"
                  }
                >
                  {t.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ============ Lot 6 — Real-time subtitles (Web Speech + LiveKit DataChannel) ============

type Caption = { name: string; text: string; ts: number };

function SubtitlesOverlay() {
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
          { name: String(parsed.name).slice(0, 60), text: String(parsed.text).slice(0, 240), ts: Date.now() },
        ]);
      }
    } catch {
      /* ignore */
    }
  });

  // Web Speech API recognition
  useEffect(() => {
    if (!enabled) return;
    const SR =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      toast.error("Sous-titres non supportés par ce navigateur (Chrome/Edge requis)");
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
        localParticipant?.name || localParticipant?.identity?.slice(0, 8) || "Participant";
      const payload = JSON.stringify({ name: myName, text });
      try {
        send?.(new TextEncoder().encode(payload), { reliable: true } as never);
      } catch {
        /* ignore send error */
      }
      setCaptions((c) => [...c.slice(-4), { name: "Vous", text, ts: Date.now() }]);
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
        <Captions className="h-3 w-3 mr-1" />
        Sous-titres {enabled ? "ON" : "OFF"}
      </Button>
      {captions.length > 0 && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-10 w-[min(90%,720px)] space-y-1 pointer-events-none">
          {captions.slice(-3).map((c, i) => (
            <div
              key={`${c.ts}-${i}`}
              className="rounded-md bg-background/90 backdrop-blur px-3 py-1.5 text-sm border shadow"
            >
              <span className="font-medium mr-2">{c.name}:</span>
              {c.text}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ============ Lot 6 — Reschedule requests (doctor) ============

function RescheduleRequestsButton({ teleconsultationId }: { teleconsultationId: string }) {
  const [open, setOpen] = useState(false);
  const listFn = useServerFn(listRescheduleRequests);
  const respondFn = useServerFn(respondToRescheduleRequest);
  const { data, refetch } = useQuery({
    queryKey: ["tc-reschedule-requests", teleconsultationId],
    queryFn: () => listFn({ data: { teleconsultationId } }),
    refetchInterval: 10000,
  });
  const items = data?.items ?? [];
  const pending = items.filter((r: any) => r.status === "pending");

  const handle = async (id: string, accept: boolean) => {
    try {
      await respondFn({ data: { requestId: id, accept } });
      toast.success(accept ? "Créneau accepté" : "Demande refusée");
      refetch();
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  };

  return (
    <>
      <Button
        size="sm"
        variant={pending.length > 0 ? "default" : "outline"}
        onClick={() => setOpen(true)}
      >
        <CalendarClock className="h-3 w-3 mr-1" />
        Replanif.
        {pending.length > 0 && (
          <Badge variant="secondary" className="ml-1 h-4 px-1 text-[10px]">
            {pending.length}
          </Badge>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" /> Demandes de replanification
            </DialogTitle>
          </DialogHeader>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Aucune demande pour le moment.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((r: any) => (
                <div
                  key={r.id}
                  className="rounded-md border p-3 flex items-start justify-between gap-3"
                >
                  <div className="text-sm">
                    <div className="font-medium">
                      {new Date(r.proposed_at).toLocaleString("fr-FR")}
                    </div>
                    {r.note && (
                      <div className="text-xs text-muted-foreground mt-1">
                        {r.note}
                      </div>
                    )}
                    <Badge variant="outline" className="mt-2 text-[10px]">
                      {r.status}
                    </Badge>
                  </div>
                  {r.status === "pending" && (
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" onClick={() => handle(r.id, true)}>
                        <CheckCircle2 className="h-3 w-3 mr-1" /> Accepter
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handle(r.id, false)}
                      >
                        <X className="h-3 w-3 mr-1" /> Refuser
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
