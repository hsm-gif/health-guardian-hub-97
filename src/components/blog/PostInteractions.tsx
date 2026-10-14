import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  recordView,
  togglePostVote,
  getMyVote,
  listComments,
  addComment,
  toggleCommentReaction,
  type BlogComment,
  type BlogReactionKind,
} from "@/lib/blog.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ArrowBigUp, ArrowBigDown, Eye, MessageCircle, Stethoscope } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { toast } from "sonner";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

const REACTIONS: { kind: BlogReactionKind; emoji: string; label: string }[] = [
  { kind: "like", emoji: "👍", label: "react_like" },
  { kind: "love", emoji: "❤️", label: "react_love" },
  { kind: "haha", emoji: "😂", label: "react_haha" },
  { kind: "wow", emoji: "😮", label: "react_wow" },
  { kind: "sad", emoji: "😢", label: "react_sad" },
  { kind: "angry", emoji: "😡", label: "react_angry" },
];

function reactionEmoji(kind: BlogReactionKind) {
  return REACTIONS.find((r) => r.kind === kind)?.emoji ?? "👍";
}

export function PostInteractions({
  postId,
  slug,
  initialScore,
  initialViews,
  initialComments,
}: {
  postId: string;
  slug: string;
  initialScore: number;
  initialViews: number;
  initialComments: number;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const recordFn = useServerFn(recordView);
  const voteFn = useServerFn(togglePostVote);
  const myVoteFn = useServerFn(getMyVote);
  const listFn = useServerFn(listComments);
  const addFn = useServerFn(addComment);
  const reactFn = useServerFn(toggleCommentReaction);

  useEffect(() => {
    const hint = `${navigator.userAgent}-${slug}`;
    recordFn({ data: { slug, viewerHint: hint } }).catch(() => {});
  }, [slug, recordFn]);

  const { data: myVote } = useQuery({
    queryKey: ["blog", "my-vote", postId, user?.id],
    queryFn: () => myVoteFn({ data: { post_id: postId } }),
    enabled: !!user,
  });

  const { data: commentsData } = useQuery({
    queryKey: ["blog", "comments", postId, user?.id ?? null],
    queryFn: () =>
      listFn({ data: { post_id: postId, viewer_id: user?.id ?? null } }),
  });

  const [score, setScore] = useState(initialScore);
  const voteMut = useMutation({
    mutationFn: (v: 1 | -1) => voteFn({ data: { post_id: postId, value: v } }),
    onSuccess: (res) => {
      const prev = myVote?.value ?? 0;
      setScore((s) => s - prev + res.value);
      qc.invalidateQueries({ queryKey: ["blog", "my-vote", postId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [body, setBody] = useState("");
  const addMut = useMutation({
    mutationFn: (input: { body: string; parent_id?: string | null }) =>
      addFn({ data: { post_id: postId, body: input.body, parent_id: input.parent_id ?? null } }),
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["blog", "comments", postId] });
      toast.success(t("cm_comment_posted"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reactMut = useMutation({
    mutationFn: (v: { comment_id: string; kind: BlogReactionKind }) =>
      reactFn({ data: v }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["blog", "comments", postId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const comments = commentsData?.comments ?? [];
  const childrenOf = (id: string | null) =>
    comments.filter((c) => c.parent_id === id);
  const roots = childrenOf(null);

  return (
    <div className="mt-12 space-y-8 border-t pt-8">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-1 rounded-full border bg-card px-2 py-1">
          <Button
            size="icon"
            variant={myVote?.value === 1 ? "default" : "ghost"}
            className="h-8 w-8"
            disabled={!user || voteMut.isPending}
            onClick={() => voteMut.mutate(1)}
            aria-label={t("cm_vote_up")}
          >
            <ArrowBigUp className="h-5 w-5" />
          </Button>
          <span className="min-w-6 text-center text-sm font-semibold">{score}</span>
          <Button
            size="icon"
            variant={myVote?.value === -1 ? "default" : "ghost"}
            className="h-8 w-8"
            disabled={!user || voteMut.isPending}
            onClick={() => voteMut.mutate(-1)}
            aria-label={t("cm_vote_down")}
          >
            <ArrowBigDown className="h-5 w-5" />
          </Button>
        </div>
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <Eye className="h-4 w-4" /> {initialViews + 1} lectures
        </span>
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          <MessageCircle className="h-4 w-4" /> {initialComments} commentaires
        </span>
        {!user && (
          <Link to="/login" className="text-sm text-primary underline">
            {t("cm_login_to_vote")}
          </Link>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">{t("cm_comments")}</h2>
        {user ? (
          <div className="space-y-2">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t("cm_placeholder")}
              rows={3}
              maxLength={2000}
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={!body.trim() || addMut.isPending}
                onClick={() => addMut.mutate({ body })}
              >
                {t("grp_publish")}
              </Button>
            </div>
          </div>
        ) : null}

        {roots.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("cm_none")}</p>
        ) : (
          <ul className="space-y-4">
            {roots.map((c) => (
              <CommentNode
                key={c.id}
                c={c}
                childrenOf={childrenOf}
                depth={0}
                canReply={!!user}
                onReply={(parent_id, b) => addMut.mutate({ body: b, parent_id })}
                onReact={(comment_id, kind) =>
                  reactMut.mutate({ comment_id, kind })
                }
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CommentNode({
  c,
  childrenOf,
  depth,
  canReply,
  onReply,
  onReact,
}: {
  c: BlogComment;
  childrenOf: (id: string | null) => BlogComment[];
  depth: number;
  canReply: boolean;
  onReply: (parent_id: string, body: string) => void;
  onReact: (comment_id: string, kind: BlogReactionKind) => void;
}) {
  const { t, lang } = useI18n();
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState("");
  const replies = childrenOf(c.id);
  const totalReactions = Object.values(c.reactions).reduce((a, b) => a + b, 0);
  const topReactions = (Object.entries(c.reactions) as [BlogReactionKind, number][])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
  const indent = Math.min(depth, 3);

  return (
    <li
      className="rounded-lg border bg-card p-4"
      style={indent > 0 ? { marginLeft: indent * 16 } : undefined}
    >
      <div className="flex items-center gap-2">
        <Link to="/u/$id" params={{ id: c.author_id }} className="shrink-0">
          <Avatar className="h-8 w-8">
            {c.author_avatar ? <AvatarImage src={c.author_avatar} /> : null}
            <AvatarFallback>{(c.author_name ?? "?").charAt(0)}</AvatarFallback>
          </Avatar>
        </Link>
        <div className="min-w-0 text-sm">
          <div className="flex items-center gap-1">
            <Link
              to="/u/$id"
              params={{ id: c.author_id }}
              className="font-medium hover:underline"
            >
              {c.author_name ?? t("common_user")}
            </Link>
            <VerifiedBadge verified={c.author_verified} size={14} />
            {c.author_is_doctor && (
              <span
                title={t("doctor")}
                className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary"
              >
                <Stethoscope className="h-2.5 w-2.5" /> {t("doctor")}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(c.created_at, lang)}
          </p>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm">{c.body}</p>

      <div className="mt-2 flex items-center gap-3 text-xs">
        <ReactionPicker
          current={c.my_reaction}
          onPick={(k) => onReact(c.id, k)}
          disabled={!canReply}
        />
        {totalReactions > 0 && (
          <span className="flex items-center gap-0.5 text-muted-foreground">
            <span className="flex -space-x-0.5">
              {topReactions.map((k) => (
                <span key={k} className="text-sm leading-none">
                  {reactionEmoji(k)}
                </span>
              ))}
            </span>
            <span className="ms-1">{totalReactions}</span>
          </span>
        )}
        {canReply && (
          <button
            type="button"
            className="font-medium text-muted-foreground hover:text-foreground"
            onClick={() => setReplying((v) => !v)}
          >
            {t("cm_reply")}
          </button>
        )}
      </div>

      {replying && (
        <div className="mt-2 space-y-2">
          <Textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={fmt(t("cm_reply_to"), { name: c.author_name ?? t("cm_this_comment") })}
            rows={2}
            maxLength={2000}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => { setReplying(false); setReply(""); }}>
              {t("cancel")}
            </Button>
            <Button
              size="sm"
              disabled={!reply.trim()}
              onClick={() => {
                onReply(c.id, reply);
                setReply("");
                setReplying(false);
              }}
            >
              {t("grp_publish")}
            </Button>
          </div>
        </div>
      )}

      {replies.length > 0 && (
        <ul className="mt-3 space-y-3">
          {replies.map((r) => (
            <CommentNode
              key={r.id}
              c={r}
              childrenOf={childrenOf}
              depth={depth + 1}
              canReply={canReply}
              onReply={onReply}
              onReact={onReact}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function ReactionPicker({
  current,
  onPick,
  disabled,
}: {
  current: BlogReactionKind | null;
  onPick: (k: BlogReactionKind) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const label = current
    ? REACTIONS.find((r) => r.kind === current)?.label ?? "react_like"
    : "react_like";
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium hover:bg-accent disabled:opacity-50 ${
            current ? "text-primary" : "text-muted-foreground"
          }`}
        >
          {current ? (
            <span className="text-base leading-none">{reactionEmoji(current)}</span>
          ) : (
            <span className="text-base leading-none">👍</span>
          )}
          <span>{t(label)}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto rounded-full p-1" sideOffset={4}>
        <div className="flex items-center gap-1">
          {REACTIONS.map((r) => (
            <button
              key={r.kind}
              type="button"
              title={t(r.label)}
              onClick={() => onPick(r.kind)}
              className={`flex h-9 w-9 items-center justify-center rounded-full text-xl transition-transform hover:scale-125 ${
                current === r.kind ? "bg-accent" : ""
              }`}
            >
              {r.emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
