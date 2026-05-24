import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Video } from "lucide-react";
import {
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { joinAsGuest } from "@/lib/teleconsultations.functions";

export const Route = createFileRoute("/g/$token")({
  component: GuestJoin,
});

type Session = {
  token: string;
  wsUrl: string;
  roomName: string;
  displayName: string;
  teleconsultation: { id: string; title: string | null; patientName: string | null };
};

function GuestJoin() {
  const { token } = Route.useParams();
  const join = useServerFn(joinAsGuest);
  const [displayName, setDisplayName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [meta, setMeta] = useState<{ title: string | null; patientName: string | null } | null>(null);

  // Pre-fetch invite metadata (with auto display name) for the lobby card
  useEffect(() => {
    join({ data: { token } })
      .then((r) => {
        setMeta({ title: r.teleconsultation.title, patientName: r.teleconsultation.patientName });
        setDisplayName(r.displayName);
      })
      .catch((e: Error) => setError(e.message));
  }, [token, join]);

  const handleJoin = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await join({ data: { token, displayName: displayName.trim() || undefined } });
      setSession(r);
    } catch (e) {
      setError((e as Error).message ?? "Impossible de rejoindre");
    } finally {
      setLoading(false);
    }
  }, [join, token, displayName]);

  if (session) {
    return (
      <div className="fixed inset-0 bg-background">
        <LiveKitRoom
          token={session.token}
          serverUrl={session.wsUrl}
          connect
          video
          audio
          data-lk-theme="default"
          style={{ height: "100vh" }}
          onDisconnected={() => setSession(null)}
        >
          <VideoConference />
          <RoomAudioRenderer />
        </LiveKitRoom>
      </div>
    );
  }

  if (error && !meta) {
    return (
      <div className="container max-w-md py-16">
        <Card>
          <CardHeader>
            <CardTitle>Lien invalide</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (!meta) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container max-w-md py-16">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Video className="h-5 w-5" />
            Rejoindre la téléconsultation
          </CardTitle>
          <CardDescription>
            {meta.title ?? "Téléconsultation"}
            {meta.patientName ? ` — patient : ${meta.patientName}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="display-name">Votre nom (affiché aux participants)</Label>
            <Input
              id="display-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ex. Mme Dupont"
              maxLength={120}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button onClick={handleJoin} disabled={loading || !displayName.trim()} className="w-full">
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Rejoindre la salle
          </Button>
          <p className="text-xs text-muted-foreground">
            Aucun compte requis. Le médecin vous a invité en tant qu'accompagnant.
            Le lien expire automatiquement.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
