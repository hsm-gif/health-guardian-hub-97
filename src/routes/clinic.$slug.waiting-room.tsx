import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";

export const Route = createFileRoute("/clinic/$slug/waiting-room")({
  component: WaitingRoomDisplay,
});

type Clinic = { id: string; name: string; logo_url: string | null };
type Queue = {
  id: string;
  ticket_number: number;
  patient_name: string;
  status: string;
  called_at: string | null;
};
type Ad = {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  media_type: string;
  link_url: string | null;
};

function WaitingRoomDisplay() {
  const { slug } = Route.useParams();
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [queue, setQueue] = useState<Queue[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  const [adIdx, setAdIdx] = useState(0);
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (ads.length < 2) return;
    const t = setInterval(() => setAdIdx((i) => (i + 1) % ads.length), 8000);
    return () => clearInterval(t);
  }, [ads.length]);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    (async () => {
      const { data: c } = await supabase
        .from("clinics")
        .select("id,name,logo_url")
        .eq("slug", slug)
        .maybeSingle();
      if (!c) {
        setLoading(false);
        return;
      }
      setClinic(c as Clinic);

      const reload = async () => {
        const { data: q } = await supabase
          .from("waiting_room_queue")
          .select("id,ticket_number,patient_name,status,called_at")
          .eq("clinic_id", c.id)
          .in("status", ["waiting", "called", "serving"])
          .order("ticket_number", { ascending: true });
        setQueue((q ?? []) as Queue[]);
      };
      await reload();

      const { data: a } = await supabase
        .from("platform_ads")
        .select("id,title,description,media_url,media_type,link_url")
        .eq("active", true)
        .order("weight", { ascending: false });
      setAds((a ?? []) as Ad[]);
      setLoading(false);

      channel = supabase
        .channel(`wr-${c.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "waiting_room_queue", filter: `clinic_id=eq.${c.id}` },
          () => reload(),
        )
        .subscribe();
    })();
    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [slug]);

  if (loading)
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  if (!clinic)
    return (
      <div className="flex h-screen items-center justify-center bg-background text-2xl">
        Clinique introuvable
      </div>
    );

  const current = queue.find((q) => q.status === "called" || q.status === "serving");
  const upcoming = queue.filter((q) => q.status === "waiting").slice(0, 6);
  const ad = ads[adIdx];

  return (
    <div className="grid h-screen grid-cols-1 lg:grid-cols-3 bg-background text-foreground">
      <div className="col-span-2 flex flex-col p-8">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {clinic.logo_url && (
              <img src={clinic.logo_url} alt="" className="h-12 w-12 rounded-full object-cover" />
            )}
            <h1 className="text-3xl font-bold">{clinic.name}</h1>
          </div>
          <div className="text-right">
            <div className="text-5xl font-bold tabular-nums">
              {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
            </div>
            <div className="text-sm text-muted-foreground">
              {now.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}
            </div>
          </div>
        </div>

        <div className="my-auto flex flex-col items-center justify-center rounded-2xl bg-primary/10 p-12">
          <div className="text-2xl uppercase text-muted-foreground">Numéro en cours</div>
          <div className="my-4 text-[12rem] font-bold leading-none text-primary tabular-nums">
            {current ? String(current.ticket_number).padStart(3, "0") : "---"}
          </div>
          <div className="text-3xl">{current?.patient_name ?? "—"}</div>
        </div>

        <div className="mt-6">
          <div className="mb-2 text-lg font-semibold">Prochains</div>
          <div className="flex flex-wrap gap-3">
            {upcoming.length === 0 && (
              <div className="text-muted-foreground">Aucun patient en attente</div>
            )}
            {upcoming.map((q) => (
              <div
                key={q.id}
                className="rounded-lg border bg-card px-4 py-2 text-2xl font-semibold tabular-nums"
              >
                {String(q.ticket_number).padStart(3, "0")}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="col-span-1 flex flex-col bg-muted/30 p-6">
        <div className="mb-3 text-sm uppercase text-muted-foreground">Publicité</div>
        {ad ? (
          <a
            href={ad.link_url ?? "#"}
            target="_blank"
            rel="noreferrer"
            className="flex flex-1 flex-col overflow-hidden rounded-xl border bg-card"
          >
            {ad.media_type === "video" ? (
              <video
                key={ad.id}
                src={ad.media_url}
                autoPlay
                muted
                loop
                playsInline
                className="h-2/3 w-full object-cover"
              />
            ) : (
              <img
                key={ad.id}
                src={ad.media_url}
                alt={ad.title}
                className="h-2/3 w-full object-cover"
              />
            )}
            <div className="flex-1 p-4">
              <div className="text-xl font-semibold">{ad.title}</div>
              {ad.description && (
                <div className="mt-2 text-muted-foreground">{ad.description}</div>
              )}
            </div>
          </a>
        ) : (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed text-muted-foreground">
            Aucune publicité
          </div>
        )}
      </div>
    </div>
  );
}
