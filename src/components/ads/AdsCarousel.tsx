import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getPlaylist, recordImpression } from "@/lib/ads.functions";
import { useI18n } from "@/lib/i18n";

type PlaylistResult = Awaited<ReturnType<typeof getPlaylist>>;
type Playlist = NonNullable<PlaylistResult["playlist"]>;
type Item = Playlist["items"][number];

export function AdsCarousel({
  slug,
  clinicId,
  fullscreen = false,
  className = "",
}: {
  slug?: string;
  clinicId?: string;
  fullscreen?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const fetchPlaylist = useServerFn(getPlaylist);
  const imp = useServerFn(recordImpression);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [idx, setIdx] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetchPlaylist({ data: { slug, clinic_id: clinicId } })
      .then((r) => setPlaylist(r.playlist))
      .catch(() => undefined);
  }, [slug, clinicId]);

  const items = playlist?.items ?? [];
  const current: Item | undefined = items[idx];

  useEffect(() => {
    if (!current) return;
    const duration = (current.duration_seconds || 8) * 1000;
    timerRef.current = setTimeout(() => {
      setIdx((i) => (i + 1) % Math.max(items.length, 1));
    }, duration);
    // log impression
    imp({
      data: { ad_id: current.ad_id, ad_kind: "platform", surface: "waiting_room" },
    }).catch(() => undefined);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [idx, current?.id, items.length]);

  if (!current?.ad) {
    return (
      <div className={`flex items-center justify-center text-muted-foreground ${className}`}>
        <p className="text-sm">{t("ad_none")}</p>
      </div>
    );
  }

  const ad = current.ad;
  const container = fullscreen
    ? "fixed inset-0 z-50 bg-black flex items-center justify-center"
    : `relative w-full overflow-hidden rounded-lg bg-muted ${className}`;

  return (
    <div className={container}>
      {ad.media_type === "video" ? (
        <video
          key={current.id}
          src={ad.media_url}
          className={fullscreen ? "max-h-screen max-w-full" : "w-full h-full object-cover"}
          autoPlay
          muted
          loop
          playsInline
        />
      ) : (
        <img
          key={current.id}
          src={ad.media_url}
          alt={ad.title}
          className={
            fullscreen
              ? "max-h-screen max-w-full animate-in fade-in duration-700"
              : "w-full h-full object-cover animate-in fade-in duration-500"
          }
        />
      )}
      {(ad.title || ad.description) && (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6 text-white">
          <h3 className="text-xl font-semibold">{ad.title}</h3>
          {ad.description && <p className="mt-1 text-sm opacity-90">{ad.description}</p>}
        </div>
      )}
      <div className="absolute top-3 right-3 flex gap-1">
        {items.map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all ${
              i === idx ? "w-6 bg-white" : "w-1.5 bg-white/40"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
