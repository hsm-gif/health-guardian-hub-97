import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LiveKitRoom, VideoConference } from "@livekit/components-react";
import "@livekit/components-styles";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { endLiveStream, getLiveStream, joinLiveStream, sendLiveChat } from "@/lib/live.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { GiftPicker } from "@/components/live/GiftPicker";
import { toast } from "sonner";
import { Gift, Send } from "lucide-react";
import { useI18n, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/live/$id")({
  component: LiveRoom,
});

type ChatMsg = { id: string; user_id: string; content: string; created_at: string };
type GiftEvt = {
  id: string;
  sender_id: string;
  gift_id: string;
  qty: number;
  coin_cost: number;
  created_at: string;
};

function LiveRoom() {
  const { t } = useI18n();
  const { id } = Route.useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const fetchStream = useServerFn(getLiveStream);
  const join = useMutation({ mutationFn: useServerFn(joinLiveStream) });
  const end = useMutation({ mutationFn: useServerFn(endLiveStream) });
  const sendChat = useMutation({ mutationFn: useServerFn(sendLiveChat) });

  const stream = useQuery({
    queryKey: ["live-stream", id],
    queryFn: () => fetchStream({ data: { id } }),
  });

  const [token, setToken] = useState<string | null>(null);
  const [wsUrl, setWsUrl] = useState<string | null>(null);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [gifts, setGifts] = useState<GiftEvt[]>([]);
  const [msg, setMsg] = useState("");
  const [showGifts, setShowGifts] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const isHost = stream.data && user && stream.data.host_id === user.id;

  useEffect(() => {
    if (!stream.data || !user) return;
    if (isHost) {
      // host: we don't call join, we mint token separately? For simplicity, host uses viewer token too — but LiveKit publish already used at create.
      // Reuse createLiveStream result via localStorage cache? Simpler: host also calls join for a subscribe token to VideoConference.
    }
    join.mutate(
      { data: { id } },
      {
        onSuccess: (r) => {
          setToken(r.token);
          setWsUrl(r.wsUrl);
        },
        onError: (e) => toast.error(e.message ?? t("live_join_failed")),
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stream.data?.id]);

  // Realtime chat + gifts
  useEffect(() => {
    if (!id) return;
    const ch = supabase
      .channel(`live:${id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "live_chat_messages",
          filter: `stream_id=eq.${id}`,
        },
        (payload) => {
          setChat((prev) => [...prev.slice(-200), payload.new as ChatMsg]);
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "live_gifts_sent",
          filter: `stream_id=eq.${id}`,
        },
        (payload) => {
          const g = payload.new as GiftEvt;
          setGifts((prev) => [...prev.slice(-30), g]);
          setTimeout(() => {
            setGifts((prev) => prev.filter((x) => x.id !== g.id));
          }, 4000);
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [chat.length]);

  const onSendChat = async () => {
    const text = msg.trim();
    if (!text) return;
    setMsg("");
    try {
      await sendChat.mutateAsync({ data: { stream_id: id, content: text } });
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  const onEnd = async () => {
    if (!confirm(t("live_confirm_end"))) return;
    await end.mutateAsync({ data: { id } });
    qc.invalidateQueries({ queryKey: ["live-list"] });
    nav({ to: "/live" });
  };

  if (stream.isLoading) return <div className="p-6">{t("state_loading")}</div>;
  if (!stream.data) return <div className="p-6">{t("live_not_found")}</div>;

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col lg:flex-row">
      <div className="relative flex-1 bg-black">
        {token && wsUrl ? (
          <LiveKitRoom
            token={token}
            serverUrl={wsUrl}
            connect
            video={!!isHost}
            audio={!!isHost}
            data-lk-theme="default"
            style={{ height: "100%" }}
          >
            <VideoConference />
          </LiveKitRoom>
        ) : (
          <div className="flex h-full items-center justify-center text-white">
            {t("live_connecting")}
          </div>
        )}

        {/* Floating gifts */}
        <div className="pointer-events-none absolute inset-x-0 bottom-24 flex flex-col items-center gap-1">
          {gifts.map((g) => (
            <div
              key={g.id}
              className="animate-in fade-in slide-in-from-bottom-4 rounded-full bg-yellow-500/80 px-3 py-1 text-sm font-semibold text-white shadow-lg"
            >
              🎁 +{g.coin_cost} coins
            </div>
          ))}
        </div>

        {/* Header overlay */}
        <div className="absolute left-2 top-2 flex items-center gap-2">
          <Badge className="bg-red-600 text-white">{t("live_badge")}</Badge>
          <Badge variant="secondary">
            {stream.data.category === "medical" ? t("cat_medical") : t("cat_social")}
          </Badge>
          <span className="rounded bg-black/50 px-2 py-1 text-xs text-white">
            🎁 {stream.data.total_gifts_coins}
          </span>
        </div>
        {isHost && (
          <Button
            onClick={onEnd}
            variant="destructive"
            size="sm"
            className="absolute right-2 top-2"
          >
            {t("live_end")}
          </Button>
        )}
      </div>

      {/* Chat panel */}
      <div className="flex w-full flex-col border-s bg-background lg:w-96">
        <div className="border-b p-3">
          <h2 className="line-clamp-2 font-semibold">{stream.data.title}</h2>
          {stream.data.description && (
            <p className="mt-1 text-xs text-muted-foreground">{stream.data.description}</p>
          )}
        </div>
        <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
          {chat.map((m) => (
            <div key={m.id} className="flex gap-2">
              <span className="font-semibold text-primary">@{m.user_id.slice(0, 6)}</span>
              <span className="break-words">{m.content}</span>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {showGifts && (
          <div className="border-t">
            <GiftPicker streamId={id} />
          </div>
        )}

        <div className="flex items-center gap-2 border-t p-2">
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setShowGifts((v) => !v)}
            aria-label={t("live_gifts")}
          >
            <Gift className={`h-5 w-5 ${showGifts ? "text-yellow-500" : ""}`} />
          </Button>
          <Input
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSendChat();
            }}
            placeholder={t("live_message_placeholder")}
            maxLength={300}
          />
          <Button
            size="icon"
            onClick={onSendChat}
            disabled={!msg.trim()}
            aria-label={t("common_send")}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
