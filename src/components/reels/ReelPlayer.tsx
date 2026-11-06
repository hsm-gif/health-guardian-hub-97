import { useEffect, useRef, useState } from "react";
import { Heart, MessageCircle, Share2, Volume2, VolumeX, Play } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { likeVideo, recordVideoView } from "@/lib/reels.functions";
import { useAuth } from "@/lib/auth";
import { useI18n, fmt } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";

export type ReelItem = {
  id: string;
  author_id: string;
  video_url: string;
  thumbnail_url: string | null;
  caption: string | null;
  category: string;
  duration_seconds: number;
  views_count: number;
  likes_count: number;
  comments_count: number;
  source_type: string;
  created_at: string;
};

export function ReelPlayer({
  item,
  active,
  muted,
  onToggleMute,
  onOpenComments,
}: {
  item: ReelItem;
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenComments: (id: string) => void;
}) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [liked, setLiked] = useState(false);
  const [localLikes, setLocalLikes] = useState(item.likes_count);
  const [showPlay, setShowPlay] = useState(false);
  const { user } = useAuth();
  const qc = useQueryClient();
  const like = useMutation({ mutationFn: useServerFn(likeVideo) });
  const view = useMutation({ mutationFn: useServerFn(recordVideoView) });

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (active) {
      el.currentTime = 0;
      el.play().catch(() => setShowPlay(true));
      if (user) view.mutate({ data: { id: item.id } });
    } else {
      el.pause();
      el.currentTime = 0;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const onLike = () => {
    if (!user) return;
    const next = !liked;
    setLiked(next);
    setLocalLikes((n) => n + (next ? 1 : -1));
    like.mutate(
      { data: { id: item.id, liked: next } },
      { onSuccess: () => qc.invalidateQueries({ queryKey: ["reels-feed"] }) },
    );
  };

  const onShare = async () => {
    const url = `${window.location.origin}/reels?v=${item.id}`;
    try {
      if (navigator.share)
        await navigator.share({ url, title: item.caption ?? t("reel_default_title") });
      else await navigator.clipboard.writeText(url);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="relative h-full w-full snap-start bg-black">
      <video
        ref={videoRef}
        src={item.video_url}
        poster={item.thumbnail_url ?? undefined}
        loop
        playsInline
        muted={muted}
        preload="metadata"
        onClick={() => {
          const el = videoRef.current;
          if (!el) return;
          if (el.paused) {
            el.play();
            setShowPlay(false);
          } else {
            el.pause();
            setShowPlay(true);
          }
        }}
        onDoubleClick={onLike}
        className="h-full w-full object-contain"
      />

      {showPlay && (
        <button
          onClick={() => {
            videoRef.current?.play();
            setShowPlay(false);
          }}
          className="absolute inset-0 flex items-center justify-center bg-black/30"
          aria-label={t("reel_play")}
        >
          <Play className="h-16 w-16 text-white/90" />
        </button>
      )}

      <button
        onClick={onToggleMute}
        className="absolute right-3 top-3 rounded-full bg-black/50 p-2 text-white"
        aria-label={muted ? t("reel_unmute") : t("reel_mute")}
      >
        {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
      </button>

      <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 bg-gradient-to-t from-black/80 to-transparent p-4 pb-6 text-white">
        <div className="min-w-0 flex-1">
          <Link
            to="/u/$id"
            params={{ id: item.author_id }}
            className="text-sm font-semibold hover:underline"
          >
            @{item.author_id.slice(0, 8)}
          </Link>
          {item.caption && <p className="mt-1 text-sm opacity-95">{item.caption}</p>}
          <p className="mt-1 text-xs opacity-70">
            {fmt(t("reel_views"), { n: item.views_count })} ·{" "}
            {item.source_type === "live_replay"
              ? t("reel_live_replay")
              : codeLabel(t, "cat_", item.category)}
          </p>
        </div>
        <div className="flex flex-col items-center gap-4 pb-1">
          <button onClick={onLike} className="flex flex-col items-center">
            <Heart className={`h-7 w-7 ${liked ? "fill-red-500 text-red-500" : ""}`} />
            <span className="text-xs">{localLikes}</span>
          </button>
          <button onClick={() => onOpenComments(item.id)} className="flex flex-col items-center">
            <MessageCircle className="h-7 w-7" />
            <span className="text-xs">{item.comments_count}</span>
          </button>
          <button onClick={onShare} className="flex flex-col items-center">
            <Share2 className="h-7 w-7" />
            <span className="text-xs">{t("share_label")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
