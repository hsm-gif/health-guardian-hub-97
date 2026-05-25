import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listModerationComments, moderateComment } from "@/lib/blog.functions";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MessagesSquare, Check, EyeOff } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/admin/blog/comments")({
  component: BlogCommentsModeration,
});

function BlogCommentsModeration() {
  const { isPlatformAdmin, isDoctor, loading } = useAuth();
  const canModerate = isPlatformAdmin || isDoctor;
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !canModerate) navigate({ to: "/dashboard" });
  }, [loading, canModerate, navigate]);

  const [status, setStatus] = useState<"pending" | "approved" | "hidden">("pending");
  const listFn = useServerFn(listModerationComments);
  const moderateFn = useServerFn(moderateComment);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["blog", "moderation", status],
    queryFn: () => listFn({ data: { status } }),
    enabled: canModerate,
  });

  const mut = useMutation({
    mutationFn: ({ id, next }: { id: string; next: "approved" | "hidden" }) =>
      moderateFn({ data: { id, status: next } }),
    onSuccess: () => {
      toast.success("Commentaire mis à jour");
      qc.invalidateQueries({ queryKey: ["blog", "moderation"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const comments = data?.comments ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <MessagesSquare className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Modération · commentaires</h1>
            <p className="text-sm text-muted-foreground">
              {isPlatformAdmin
                ? "Tous les commentaires de la plateforme."
                : "Commentaires sur vos articles."}
            </p>
          </div>
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending">En attente</SelectItem>
            <SelectItem value="approved">Approuvés</SelectItem>
            <SelectItem value="hidden">Masqués</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : comments.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-muted-foreground">
            Aucun commentaire {status === "pending" ? "en attente" : status === "hidden" ? "masqué" : "approuvé"}.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {comments.map((c: any) => (
            <Card key={c.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium">{c.author_name ?? "Utilisateur"}</span>
                    <span className="text-muted-foreground">·</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(c.created_at).toLocaleString("fr-FR")}
                    </span>
                    <Badge
                      variant={
                        c.status === "approved"
                          ? "default"
                          : c.status === "pending"
                            ? "secondary"
                            : "outline"
                      }
                    >
                      {c.status}
                    </Badge>
                  </div>
                  {c.post_slug && (
                    <Link
                      to="/blog/$slug"
                      params={{ slug: c.post_slug }}
                      className="text-xs text-primary hover:underline"
                    >
                      sur « {c.post_title} »
                    </Link>
                  )}
                </div>
                <p className="whitespace-pre-wrap text-sm">{c.body}</p>
                <div className="flex justify-end gap-2">
                  {c.status !== "approved" && (
                    <Button
                      size="sm"
                      onClick={() => mut.mutate({ id: c.id, next: "approved" })}
                      disabled={mut.isPending}
                    >
                      <Check className="mr-1 h-3.5 w-3.5" /> Approuver
                    </Button>
                  )}
                  {c.status !== "hidden" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => mut.mutate({ id: c.id, next: "hidden" })}
                      disabled={mut.isPending}
                    >
                      <EyeOff className="mr-1 h-3.5 w-3.5" /> Masquer
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
