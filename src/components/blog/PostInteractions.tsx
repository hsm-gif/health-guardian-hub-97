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
  type BlogComment,
} from "@/lib/blog.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { ArrowBigUp, ArrowBigDown, Eye, MessageCircle } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";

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
  const { user } = useAuth();
  const qc = useQueryClient();
  const recordFn = useServerFn(recordView);
  const voteFn = useServerFn(togglePostVote);
  const myVoteFn = useServerFn(getMyVote);
  const listFn = useServerFn(listComments);
  const addFn = useServerFn(addComment);

  // Fire-and-forget view increment once on mount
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
    queryKey: ["blog", "comments", postId],
    queryFn: () => listFn({ data: { post_id: postId } }),
  });

  const [score, setScore] = useState(initialScore);
  const voteMut = useMutation({
    mutationFn: (v: 1 | -1) => voteFn({ data: { post_id: postId, value: v } }),
    onSuccess: (res, v) => {
      const prev = myVote?.value ?? 0;
      const next = res.value;
      setScore((s) => s - prev + next);
      qc.invalidateQueries({ queryKey: ["blog", "my-vote", postId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [body, setBody] = useState("");
  const addMut = useMutation({
    mutationFn: () => addFn({ data: { post_id: postId, body } }),
    onSuccess: () => {
      setBody("");
      qc.invalidateQueries({ queryKey: ["blog", "comments", postId] });
      toast.success("Commentaire publié");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const comments = commentsData?.comments ?? [];
  const roots = comments.filter((c) => !c.parent_id);
  const childrenOf = (id: string) => comments.filter((c) => c.parent_id === id);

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
            aria-label="Voter pour"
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
            aria-label="Voter contre"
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
            Connectez-vous pour voter et commenter
          </Link>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-semibold">Commentaires</h2>
        {user ? (
          <div className="space-y-2">
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Partagez votre avis…"
              rows={3}
              maxLength={2000}
            />
            <div className="flex justify-end">
              <Button
                size="sm"
                disabled={!body.trim() || addMut.isPending}
                onClick={() => addMut.mutate()}
              >
                Publier
              </Button>
            </div>
          </div>
        ) : null}

        {roots.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun commentaire pour l'instant.</p>
        ) : (
          <ul className="space-y-4">
            {roots.map((c) => (
              <CommentItem key={c.id} c={c} replies={childrenOf(c.id)} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CommentItem({ c, replies }: { c: BlogComment; replies: BlogComment[] }) {
  return (
    <li className="rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2">
        <Avatar className="h-8 w-8">
          {c.author_avatar ? <AvatarImage src={c.author_avatar} /> : null}
          <AvatarFallback>{(c.author_name ?? "?").charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="text-sm">
          <p className="font-medium">{c.author_name ?? "Utilisateur"}</p>
          <p className="text-xs text-muted-foreground">
            {new Date(c.created_at).toLocaleString("fr-FR")}
          </p>
        </div>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-sm">{c.body}</p>
      {replies.length > 0 && (
        <ul className="mt-3 space-y-2 border-l-2 pl-4">
          {replies.map((r) => (
            <li key={r.id} className="text-sm">
              <span className="font-medium">{r.author_name ?? "Utilisateur"}</span>{" "}
              <span className="text-muted-foreground">·</span>
              <p className="whitespace-pre-wrap">{r.body}</p>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
