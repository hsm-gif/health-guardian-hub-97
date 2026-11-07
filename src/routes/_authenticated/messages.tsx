import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Loader2,
  Send,
  MessageSquare,
  Building2,
  User,
  PenSquare,
  Search,
  Paperclip,
  Mic,
  Square,
  FileText,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import {
  markConversationRead,
  sendMessage,
  openOrCreateDirectConversation,
  uploadChatAttachment,
  getSignedAttachmentUrl,
  type Attachment,
} from "@/lib/messaging";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useI18n, fmt } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/messages")({
  component: MessagesPage,
  // Plain check: route options are in the shared browser entry, where zod
  // would weigh on every page.
  // A conversation id that is not a UUID is ignored (the queries would be refused).
  validateSearch: (s: Record<string, unknown>): { c?: string } =>
    typeof s.c === "string" && /^[0-9a-f-]{36}$/i.test(s.c) ? { c: s.c } : {},
});

type Convo = {
  id: string;
  kind: "direct" | "clinic";
  clinic_id: string | null;
  created_by: string;
  last_message_at: string;
  // joined
  title: string;
  subtitle: string;
  avatarUrl: string | null;
  unread: number;
  last_read_at: string | null;
};

type Msg = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  attachments?: Attachment[] | null;
};

function MessagesPage() {
  const { t } = useI18n();
  const { user, roles } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const activeId = search.c ?? null;
  const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");

  const [convos, setConvos] = useState<Convo[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [profileMap, setProfileMap] = useState<
    Record<string, { full_name: string | null; avatar_url: string | null }>
  >({});
  const scrollRef = useRef<HTMLDivElement>(null);

  // New-message dialog (doctors only)
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeQuery, setComposeQuery] = useState("");
  const [composeResults, setComposeResults] = useState<
    Array<{
      id: string;
      full_name: string | null;
      avatar_url: string | null;
      specialty: string | null;
    }>
  >([]);
  const [composeSearching, setComposeSearching] = useState(false);
  const [composeStarting, setComposeStarting] = useState(false);

  const loadConvos = async () => {
    if (!user) return;
    setLoadingConvos(true);
    const { data: parts } = await supabase
      .from("conversation_participants")
      .select("conversation_id, last_read_at")
      .eq("user_id", user.id);
    const ids = (parts ?? []).map((p) => p.conversation_id);
    if (ids.length === 0) {
      setConvos([]);
      setLoadingConvos(false);
      return;
    }
    const readMap = new Map<string, string | null>(
      (parts ?? []).map((p) => [p.conversation_id, p.last_read_at as string | null]),
    );

    const [{ data: rawConvos }, { data: otherParts }, { data: clinics }, { data: lastMsgs }] =
      await Promise.all([
        supabase
          .from("conversations")
          .select("*")
          .in("id", ids)
          .order("last_message_at", { ascending: false }),
        supabase
          .from("conversation_participants")
          .select("conversation_id, user_id")
          .in("conversation_id", ids),
        supabase
          .from("clinics")
          .select("id, name, logo_url, slug")
          .in("id", ids.length ? ids : [""]),
        supabase
          .from("messages")
          .select("conversation_id, body, created_at, sender_id")
          .in("conversation_id", ids)
          .order("created_at", { ascending: false }),
      ]);

    // For direct convos, find the other user. For clinic convos, find clinic info.
    const otherByConv = new Map<string, string[]>();
    (otherParts ?? []).forEach((p) => {
      if (p.user_id === user.id) return;
      const arr = otherByConv.get(p.conversation_id) ?? [];
      arr.push(p.user_id);
      otherByConv.set(p.conversation_id, arr);
    });

    const allOtherUserIds = Array.from(new Set([...otherByConv.values()].flat()));
    let profiles: Record<string, { full_name: string | null; avatar_url: string | null }> = {};
    if (allOtherUserIds.length > 0) {
      const { data: profs } = await supabase
        .from("public_profiles")
        .select("id, full_name, avatar_url")
        .in("id", allOtherUserIds);
      profiles = Object.fromEntries(
        (profs ?? []).map((p) => [p.id, { full_name: p.full_name, avatar_url: p.avatar_url }]),
      );
    }
    setProfileMap(profiles);

    // Clinic lookup
    const clinicById = new Map<string, { name: string; logo_url: string | null }>();
    const clinicConvIds = (rawConvos ?? [])
      .filter((c) => c.kind === "clinic" && c.clinic_id)
      .map((c) => c.clinic_id as string);
    if (clinicConvIds.length > 0) {
      const { data: cl } = await supabase
        .from("clinics")
        .select("id, name, logo_url")
        .in("id", clinicConvIds);
      (cl ?? []).forEach((c) => clinicById.set(c.id, { name: c.name, logo_url: c.logo_url }));
    }

    // Last message snippet per conv
    const snippet = new Map<string, { body: string; created_at: string; sender_id: string }>();
    (lastMsgs ?? []).forEach((m) => {
      if (!snippet.has(m.conversation_id)) {
        snippet.set(m.conversation_id, {
          body: m.body,
          created_at: m.created_at,
          sender_id: m.sender_id,
        });
      }
    });
    // Unread count
    const unreadCount = new Map<string, number>();
    (lastMsgs ?? []).forEach((m) => {
      const lr = readMap.get(m.conversation_id);
      if (m.sender_id !== user.id && (!lr || new Date(m.created_at) > new Date(lr))) {
        unreadCount.set(m.conversation_id, (unreadCount.get(m.conversation_id) ?? 0) + 1);
      }
    });

    const enriched: Convo[] = (rawConvos ?? []).map((c) => {
      let title = "Conversation";
      let subtitle = "";
      let avatarUrl: string | null = null;
      if (c.kind === "clinic" && c.clinic_id) {
        const cl = clinicById.get(c.clinic_id);
        title = cl?.name ?? t("msg_clinic_fallback");
        subtitle = t("msg_clinic_subtitle");
        avatarUrl = cl?.logo_url ?? null;
      } else {
        const others = otherByConv.get(c.id) ?? [];
        const otherProf = others[0] ? profiles[others[0]] : undefined;
        title = otherProf?.full_name || t("common_user");
        avatarUrl = otherProf?.avatar_url ?? null;
        const s = snippet.get(c.id);
        subtitle = s?.body?.slice(0, 60) ?? "";
      }
      return {
        id: c.id,
        kind: c.kind as "direct" | "clinic",
        clinic_id: c.clinic_id,
        created_by: c.created_by,
        last_message_at: c.last_message_at,
        title,
        subtitle,
        avatarUrl,
        unread: unreadCount.get(c.id) ?? 0,
        last_read_at: readMap.get(c.id) ?? null,
      };
    });

    setConvos(enriched);
    setLoadingConvos(false);
  };

  useEffect(() => {
    loadConvos();
    if (!user) return;
    // Subscribe to all messages to refresh list
    const channel = supabase
      .channel(`messages-list-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => {
        loadConvos();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Load messages for the active conversation
  useEffect(() => {
    if (!activeId || !user) {
      setMsgs([]);
      return;
    }
    let cancel = false;
    setLoadingMsgs(true);
    (async () => {
      const { data } = await supabase
        .from("messages")
        .select("*")
        .eq("conversation_id", activeId)
        .order("created_at", { ascending: true });
      if (cancel) return;
      // attachments is a jsonb column: the shape is the app's own (Attachment[]).
      setMsgs((data ?? []) as unknown as Msg[]);
      setLoadingMsgs(false);
      await markConversationRead(activeId);
    })();
    const channel = supabase
      .channel(`messages-${activeId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `conversation_id=eq.${activeId}`,
        },
        (payload) => {
          setMsgs((prev) => [...prev, payload.new as Msg]);
          markConversationRead(activeId);
        },
      )
      .subscribe();
    return () => {
      cancel = true;
      supabase.removeChannel(channel);
    };
  }, [activeId, user?.id]);

  // Scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [msgs.length]);

  const active = useMemo(() => convos.find((c) => c.id === activeId) ?? null, [convos, activeId]);

  // Search profiles for the compose dialog (doctors only)
  useEffect(() => {
    if (!composeOpen || !isDoctor) return;
    const q = composeQuery.trim();
    let cancel = false;
    setComposeSearching(true);
    const timer = setTimeout(async () => {
      let req = supabase
        .from("public_profiles")
        .select("id, full_name, avatar_url, specialty")
        .neq("id", user?.id ?? "")
        .limit(20);
      if (q.length > 0) req = req.ilike("full_name", `%${q}%`);
      else req = req.order("full_name", { ascending: true });
      const { data } = await req;
      if (cancel) return;
      setComposeResults((data ?? []) as typeof composeResults);
      setComposeSearching(false);
    }, 250);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [composeOpen, composeQuery, isDoctor, user?.id]);

  const startConversationWith = async (otherUserId: string) => {
    setComposeStarting(true);
    try {
      const convId = await openOrCreateDirectConversation(otherUserId);
      setComposeOpen(false);
      setComposeQuery("");
      navigate({ to: "/messages", search: { c: convId } });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t("error");
      if (msg === "recipient_blocks_messages") {
        toast.error(t("msg_refuses"));
      } else if (msg === "cannot_message_self") {
        toast.error(t("msg_self"));
      } else {
        toast.error(t("msg_open_failed"));
      }
    } finally {
      setComposeStarting(false);
    }
  };

  // Pending attachments (selected but not yet sent)
  const [pending, setPending] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Voice recording
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !activeId) return;
    setUploading(true);
    try {
      const uploaded: Attachment[] = [];
      for (const f of Array.from(files)) {
        if (f.size > 20 * 1024 * 1024) {
          toast.error(`${f.name}: max 20 Mo`);
          continue;
        }
        uploaded.push(await uploadChatAttachment(activeId, f));
      }
      setPending((p) => [...p, ...uploaded]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("msg_file_failed"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const startRecording = async () => {
    if (!activeId) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedChunksRef.current, { type: "audio/webm" });
        const file = new File([blob], `vocal-${Date.now()}.webm`, { type: "audio/webm" });
        setUploading(true);
        try {
          const att = await uploadChatAttachment(activeId, file);
          setPending((p) => [...p, att]);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : t("msg_record_failed"));
        } finally {
          setUploading(false);
        }
      };
      mr.start();
      mediaRecorderRef.current = mr;
      setRecording(true);
    } catch {
      toast.error(t("msg_mic_unavailable"));
    }
  };

  const stopRecording = () => {
    mediaRecorderRef.current?.stop();
    mediaRecorderRef.current = null;
    setRecording(false);
  };

  const handleSend = async () => {
    if (!activeId || (!draft.trim() && pending.length === 0)) return;
    setSending(true);
    try {
      await sendMessage(activeId, draft, pending);
      setDraft("");
      setPending([]);
    } catch {
      toast.error(t("common_send_failed"));
    } finally {
      setSending(false);
    }
  };

  const totalUnread = convos.reduce((s, c) => s + c.unread, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <MessageSquare className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h1 className="text-xl font-bold">{t("nav_messages")}</h1>
          <p className="text-xs text-muted-foreground">
            {totalUnread > 0 ? fmt(t("msg_unread"), { n: totalUnread }) : t("msg_no_unread")}
          </p>
        </div>
        {isDoctor && (
          <Button size="sm" onClick={() => setComposeOpen(true)} data-tour="messages-new">
            <PenSquare className="h-4 w-4" />
            {t("msg_new")}
          </Button>
        )}
      </div>

      <div className="grid h-[calc(100vh-12rem)] gap-3 md:grid-cols-[320px_1fr]">
        {/* Conversations list */}
        <Card
          className={cn("flex flex-col overflow-hidden", activeId && "hidden md:flex")}
          data-tour="messages-list"
        >
          <div className="border-b p-3 text-sm font-semibold">{t("msg_conversations")}</div>
          <div className="flex-1 overflow-y-auto">
            {loadingConvos ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : convos.length === 0 ? (
              <p className="p-6 text-center text-sm text-muted-foreground">
                {t("msg_no_conversations")}
              </p>
            ) : (
              <ul className="divide-y">
                {convos.map((c) => (
                  <li key={c.id}>
                    <button
                      onClick={() => navigate({ to: "/messages", search: { c: c.id } })}
                      className={cn(
                        "flex w-full items-start gap-3 p-3 text-start hover:bg-accent",
                        activeId === c.id && "bg-accent",
                      )}
                    >
                      <Avatar className="h-9 w-9">
                        {c.avatarUrl && <AvatarImage src={c.avatarUrl} alt="" />}
                        <AvatarFallback>
                          {c.kind === "clinic" ? (
                            <Building2 className="h-4 w-4" />
                          ) : (
                            <User className="h-4 w-4" />
                          )}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{c.title}</span>
                          {c.unread > 0 && (
                            <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
                              {c.unread}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          {c.subtitle || "—"}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        {/* Active thread */}
        <Card className={cn("flex flex-col overflow-hidden", !activeId && "hidden md:flex")}>
          {active ? (
            <>
              <div className="flex items-center gap-3 border-b p-3">
                <button
                  className="rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-accent md:hidden"
                  onClick={() => navigate({ to: "/messages", search: {} })}
                >
                  ←
                </button>
                <Avatar className="h-8 w-8">
                  {active.avatarUrl && <AvatarImage src={active.avatarUrl} alt="" />}
                  <AvatarFallback>
                    {active.kind === "clinic" ? (
                      <Building2 className="h-4 w-4" />
                    ) : (
                      <User className="h-4 w-4" />
                    )}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{active.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {active.kind === "clinic" ? t("msg_clinic_team") : t("msg_private")}
                  </p>
                </div>
              </div>

              <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto p-3">
                {loadingMsgs ? (
                  <div className="flex h-full items-center justify-center">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : msgs.length === 0 ? (
                  <p className="py-12 text-center text-sm text-muted-foreground">
                    {t("msg_empty")}
                  </p>
                ) : (
                  msgs.map((m) => {
                    const mine = m.sender_id === user?.id;
                    const sender = profileMap[m.sender_id];
                    return (
                      <div
                        key={m.id}
                        className={cn("flex gap-2", mine ? "justify-end" : "justify-start")}
                      >
                        {!mine && (
                          <Avatar className="h-7 w-7">
                            {sender?.avatar_url && <AvatarImage src={sender.avatar_url} alt="" />}
                            <AvatarFallback>{(sender?.full_name ?? "?")[0]}</AvatarFallback>
                          </Avatar>
                        )}
                        <div
                          className={cn(
                            "max-w-[78%] rounded-2xl px-3 py-2 text-sm",
                            mine
                              ? "bg-primary text-primary-foreground"
                              : "bg-muted text-foreground",
                          )}
                        >
                          {!mine && active.kind === "clinic" && (
                            <p className="mb-0.5 text-[10px] font-medium opacity-80">
                              {sender?.full_name ?? t("cm_member")}
                            </p>
                          )}
                          {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                            <div className="mb-1 space-y-1">
                              {m.attachments.map((a, i) => (
                                <AttachmentView key={i} a={a} mine={mine} />
                              ))}
                            </div>
                          )}
                          {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                          <p
                            className={cn(
                              "mt-1 text-[10px]",
                              mine ? "opacity-80" : "text-muted-foreground",
                            )}
                          >
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {pending.length > 0 && (
                <div className="flex flex-wrap gap-2 border-t p-2">
                  {pending.map((a, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 rounded-md border bg-muted px-2 py-1 text-xs"
                    >
                      {a.kind === "image" ? (
                        <img src={a.url} alt="" className="h-8 w-8 rounded object-cover" />
                      ) : a.kind === "audio" ? (
                        <Mic className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                      <span className="max-w-[140px] truncate">{a.name}</span>
                      <button
                        aria-label={t("a11y_remove")}
                        type="button"
                        onClick={() => setPending((p) => p.filter((_, j) => j !== i))}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-2 border-t p-2"
                data-tour="messages-composer"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={uploading || sending}
                  onClick={() => fileInputRef.current?.click()}
                  title={t("msg_attach")}
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Paperclip className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant={recording ? "destructive" : "ghost"}
                  disabled={sending}
                  onClick={recording ? stopRecording : startRecording}
                  title={recording ? t("msg_stop_recording") : t("msg_voice")}
                >
                  {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                </Button>
                <Input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={recording ? t("msg_recording") : t("msg_write")}
                  disabled={sending}
                />
                <Button
                  type="submit"
                  size="icon"
                  aria-label={t("common_send")}
                  disabled={sending || (!draft.trim() && pending.length === 0)}
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </form>
            </>
          ) : (
            <CardContent className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-muted-foreground">
              <MessageSquare className="h-8 w-8 opacity-50" />
              <p>{t("msg_select")}</p>
            </CardContent>
          )}
        </Card>
      </div>

      {isDoctor && (
        <Dialog open={composeOpen} onOpenChange={setComposeOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{t("msg_new")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  autoFocus
                  className="ps-8"
                  value={composeQuery}
                  onChange={(e) => setComposeQuery(e.target.value)}
                  placeholder={t("msg_search_user")}
                />
              </div>
              <div className="max-h-80 overflow-y-auto rounded-md border">
                {composeSearching ? (
                  <div className="flex items-center justify-center p-6">
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  </div>
                ) : composeResults.length === 0 ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">
                    {t("msg_no_user")}
                  </p>
                ) : (
                  <ul className="divide-y">
                    {composeResults.map((p) => (
                      <li key={p.id}>
                        <button
                          disabled={composeStarting}
                          onClick={() => startConversationWith(p.id)}
                          className="flex w-full items-center gap-3 p-3 text-start hover:bg-accent disabled:opacity-60"
                        >
                          <Avatar className="h-9 w-9">
                            {p.avatar_url && <AvatarImage src={p.avatar_url} alt="" />}
                            <AvatarFallback>
                              {(p.full_name ?? "?")[0]?.toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {p.full_name ?? t("common_user")}
                            </p>
                            {p.specialty && (
                              <p className="truncate text-xs text-muted-foreground">
                                {p.specialty}
                              </p>
                            )}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t("msg_disabled_note")}</p>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function useSignedAttachmentUrl(a: Attachment): string {
  const [url, setUrl] = useState<string>(a.url ?? "");
  useEffect(() => {
    let cancelled = false;
    // Always re-resolve via signed URL so legacy public URLs also work.
    getSignedAttachmentUrl(a)
      .then((u) => {
        if (!cancelled) setUrl(u);
      })
      .catch(() => {
        if (!cancelled) setUrl(a.url ?? "");
      });
    return () => {
      cancelled = true;
    };
  }, [a.path, a.url]);
  return url;
}

function AttachmentView({ a, mine }: { a: Attachment; mine: boolean }) {
  const url = useSignedAttachmentUrl(a);
  if (a.kind === "image") {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="block">
        <img src={url} alt={a.name} className="max-h-60 max-w-full rounded-md object-cover" />
      </a>
    );
  }
  if (a.kind === "audio") {
    return <audio src={url} controls className="w-full max-w-[260px]" />;
  }
  if (a.kind === "video") {
    return <video src={url} controls className="max-h-60 max-w-full rounded-md" />;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "flex items-center gap-2 rounded-md border px-2 py-1 text-xs underline-offset-2 hover:underline",
        mine ? "border-primary-foreground/30" : "border-border",
      )}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <span className="max-w-[200px] truncate">{a.name}</span>
    </a>
  );
}
