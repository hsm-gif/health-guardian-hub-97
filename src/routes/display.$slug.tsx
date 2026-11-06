import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2 } from "lucide-react";
import { AdsCarousel } from "@/components/ads/AdsCarousel";
import { useI18n } from "@/lib/i18n";
import { localeFor } from "@/lib/format";

export const Route = createFileRoute("/display/$slug")({
  component: WaitingRoomDisplay,
});

type Clinic = { id: string; name: string; logo_url: string | null };
type Queue = {
  id: string;
  ticket_number: number;

  status: string;
  called_at: string | null;
};

function WaitingRoomDisplay() {
  const { t, lang } = useI18n();
  const { slug } = Route.useParams();
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [queue, setQueue] = useState<Queue[]>([]);
  const [now, setNow] = useState(new Date());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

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
          .from("waiting_room_queue_public" as never)
          .select("id,ticket_number,status,called_at")
          .eq("clinic_id", c.id)
          .order("ticket_number", { ascending: true });
        setQueue((q ?? []) as Queue[]);
      };
      await reload();

      setLoading(false);

      // Anonymous display screens poll the safe view instead of subscribing
      // to the base table (which now excludes anon reads to protect PII).
      const interval = setInterval(reload, 5000);
      channel = { unsubscribe: () => clearInterval(interval) } as never;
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
        {t("disp_not_found")}
      </div>
    );

  const current = queue.find((q) => q.status === "called" || q.status === "serving");
  const upcoming = queue.filter((q) => q.status === "waiting").slice(0, 6);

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
          <div className="text-end">
            <div className="text-5xl font-bold tabular-nums">
              {now.toLocaleTimeString(localeFor(lang), { hour: "2-digit", minute: "2-digit" })}
            </div>
            <div className="text-sm text-muted-foreground">
              {now.toLocaleDateString(localeFor(lang), {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </div>
          </div>
        </div>

        <div className="my-auto flex flex-col items-center justify-center rounded-2xl bg-primary/10 p-12">
          <div className="text-2xl uppercase text-muted-foreground">{t("disp_now_serving")}</div>
          <div className="my-4 text-[12rem] font-bold leading-none text-primary tabular-nums">
            {current ? String(current.ticket_number).padStart(3, "0") : "---"}
          </div>
          <div className="text-3xl">{current ? t("disp_please_come") : "—"}</div>
        </div>

        <div className="mt-6">
          <div className="mb-2 text-lg font-semibold">{t("disp_next")}</div>
          <div className="flex flex-wrap gap-3">
            {upcoming.length === 0 && <div className="text-muted-foreground">{t("disp_none")}</div>}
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
        <div className="mb-3 text-sm uppercase text-muted-foreground">{t("disp_ads")}</div>
        <AdsCarousel slug={slug} clinicId={clinic.id} className="flex-1 min-h-[60vh]" />
      </div>
    </div>
  );
}
