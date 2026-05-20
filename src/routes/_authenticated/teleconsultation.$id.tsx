import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import {
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
  ControlBar,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  getTeleconsultationToken,
  endTeleconsultation,
} from "@/lib/teleconsultations.functions";

export const Route = createFileRoute("/_authenticated/teleconsultation/$id")({
  component: TeleconsultationRoom,
});

function TeleconsultationRoom() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const getToken = useServerFn(getTeleconsultationToken);
  const endFn = useServerFn(endTeleconsultation);

  const [token, setToken] = useState<string | null>(null);
  const [wsUrl, setWsUrl] = useState<string | null>(null);
  const [role, setRole] = useState<"doctor" | "patient">("patient");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getToken({ data: { teleconsultationId: id } })
      .then((r) => {
        setToken(r.token);
        setWsUrl(r.wsUrl);
        setRole(r.role as "doctor" | "patient");
      })
      .catch((e) => setError(e.message ?? "Erreur"));
  }, [id, getToken]);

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
        <Button onClick={() => navigate({ to: "/teleconsultations" })}>
          Retour
        </Button>
      </div>
    );
  }

  if (!token || !wsUrl) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-muted-foreground">
        Connexion à la salle…
      </div>
    );
  }

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">
          Téléconsultation {role === "doctor" ? "(Médecin)" : "(Patient)"}
        </h1>
        {role === "doctor" && (
          <Button variant="destructive" onClick={handleEnd}>
            Terminer la consultation
          </Button>
        )}
      </div>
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
