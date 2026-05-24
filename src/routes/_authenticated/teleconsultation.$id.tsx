import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
  ControlBar,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Copy, Loader2, UserCheck } from "lucide-react";
import {
  getTeleconsultationToken,
  endTeleconsultation,
  requestJoinTeleconsultation,
  listParticipants,
  admitParticipant,
} from "@/lib/teleconsultations.functions";

export const Route = createFileRoute("/_authenticated/teleconsultation/$id")({
  component: TeleconsultationRoom,
});

function TeleconsultationRoom() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const getToken = useServerFn(getTeleconsultationToken);
  const endFn = useServerFn(endTeleconsultation);
  const requestJoin = useServerFn(requestJoinTeleconsultation);
  const admitFn = useServerFn(admitParticipant);
  const listFn = useServerFn(listParticipants);

  const [token, setToken] = useState<string | null>(null);
  const [wsUrl, setWsUrl] = useState<string | null>(null);
  const [role, setRole] = useState<"doctor" | "patient">("patient");
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [waiting, setWaiting] = useState(false);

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

  // Poll while waiting in lobby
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
      if (r.admitted) {
        await tryConnect();
      } else {
        setWaiting(true);
        toast.info("En attente d'admission par le médecin");
      }
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    } finally {
      setJoining(false);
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
        <Button onClick={handleRequestJoin} disabled={joining}>
          Rejoindre la consultation
        </Button>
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

      {role === "doctor" && (
        <LobbyPanel
          id={id}
          listFn={listFn}
          admitFn={admitFn}
        />
      )}

      <div className="flex-1 rounded-lg overflow-hidden border">
        <LiveKitRoom
          token={token}
          serverUrl={wsUrl}
          connect
          video
          audio
          onDisconnected={() => {
            if (role !== "doctor") navigate({ to: "/teleconsultations" });
          }}
          data-lk-theme="default"
          style={{ height: "100%" }}
        >
          <VideoConference />
          <RoomAudioRenderer />
          <ControlBar />
        </LiveKitRoom>
      </div>
    </div>
  );
}

function LobbyPanel({
  id,
  listFn,
  admitFn,
}: {
  id: string;
  listFn: ReturnType<typeof useServerFn<typeof listParticipants>>;
  admitFn: ReturnType<typeof useServerFn<typeof admitParticipant>>;
}) {
  const { data, refetch } = useQuery({
    queryKey: ["tc-participants", id],
    queryFn: () => listFn({ data: { teleconsultationId: id } }),
    refetchInterval: 4000,
  });
  const pending = (data?.items ?? []).filter((p: any) => !p.admitted && p.role !== "doctor");
  if (pending.length === 0) return null;
  return (
    <Card>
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
              refetch();
            }}
          >
            <UserCheck className="h-3 w-3 mr-1" />
            Admettre {p.user_id.slice(0, 6)}
          </Button>
        ))}
      </CardContent>
    </Card>
  );
}
