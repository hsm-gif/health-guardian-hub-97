import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Star, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useI18n } from "@/lib/i18n";

type Review = {
  id: string;
  reviewer_id: string;
  rating: number;
  comment: string | null;
  approved: boolean;
  created_at: string;
  reviewer?: { full_name: string | null; avatar_url: string | null } | null;
};

interface Props {
  doctorId: string;
  ar?: boolean;
}

export function DoctorReviews({ doctorId, ar = false }: Props) {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const reviewsQ = useQuery({
    queryKey: ["doctor_reviews", doctorId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("doctor_reviews")
        .select("id, reviewer_id, rating, comment, approved, created_at")
        .eq("doctor_id", doctorId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as Review[];
      const ids = Array.from(new Set(rows.map((r) => r.reviewer_id)));
      if (ids.length) {
        const { data: profs } = await supabase
          .from("public_profiles" as never)
          .select("id, full_name, avatar_url")
          .in("id", ids);
        const map = new Map(
          (
            (profs ?? []) as { id: string; full_name: string | null; avatar_url: string | null }[]
          ).map((p) => [p.id, p]),
        );
        rows.forEach((r) => (r.reviewer = map.get(r.reviewer_id) ?? null));
      }
      return rows;
    },
  });

  const statsQ = useQuery({
    queryKey: ["doctor_review_stats", doctorId],
    queryFn: async () => {
      const { data } = await supabase
        .from("doctor_review_stats" as never)
        .select("avg_rating, review_count")
        .eq("doctor_id", doctorId)
        .maybeSingle();
      return (data ?? { avg_rating: 0, review_count: 0 }) as {
        avg_rating: number;
        review_count: number;
      };
    },
  });

  const myReview = reviewsQ.data?.find((r) => r.reviewer_id === user?.id);

  const submit = async () => {
    if (!user) return;
    if (rating < 1) {
      toast.error(t("rev_choose_rating"));
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("doctor_reviews")
      .upsert(
        { doctor_id: doctorId, reviewer_id: user.id, rating, comment: comment.trim() || null },
        { onConflict: "doctor_id,reviewer_id" },
      );
    setSubmitting(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("rev_thanks"));
    setRating(0);
    setComment("");
    qc.invalidateQueries({ queryKey: ["doctor_reviews", doctorId] });
    qc.invalidateQueries({ queryKey: ["doctor_review_stats", doctorId] });
  };

  const remove = async (id: string) => {
    const { error } = await supabase.from("doctor_reviews").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    qc.invalidateQueries({ queryKey: ["doctor_reviews", doctorId] });
    qc.invalidateQueries({ queryKey: ["doctor_review_stats", doctorId] });
  };

  const stats = statsQ.data;
  const isOwner = user?.id === doctorId;

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">{t("rev_title")}</h2>
          {stats && stats.review_count > 0 && (
            <div className="flex items-center gap-1 text-sm">
              <Stars value={Number(stats.avg_rating)} />
              <span className="font-semibold">{Number(stats.avg_rating).toFixed(1)}</span>
              <span className="text-muted-foreground">({stats.review_count})</span>
            </div>
          )}
        </div>

        {user && !isOwner && !myReview && (
          <div className="space-y-2 rounded-md border p-3">
            <p className="text-xs font-medium text-muted-foreground">{t("rev_leave")}</p>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHover(n)}
                  onMouseLeave={() => setHover(0)}
                  onClick={() => setRating(n)}
                  aria-label={`${n} stars`}
                >
                  <Star
                    className={`h-6 w-6 ${
                      (hover || rating) >= n
                        ? "fill-warning text-warning-ink"
                        : "text-muted-foreground"
                    }`}
                  />
                </button>
              ))}
            </div>
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t("rev_comment")}
              rows={2}
              maxLength={1000}
            />
            <Button size="sm" onClick={submit} disabled={submitting || rating < 1}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("grp_publish")}
            </Button>
          </div>
        )}

        {reviewsQ.isLoading ? (
          <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
        ) : reviewsQ.data && reviewsQ.data.length > 0 ? (
          <ul className="space-y-3">
            {reviewsQ.data.map((r) => {
              const initials = (r.reviewer?.full_name || "U")
                .split(" ")
                .map((s) => s[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              const canDelete = user?.id === r.reviewer_id || isOwner;
              return (
                <li key={r.id} className="flex gap-3 border-b pb-3 last:border-0">
                  <Avatar className="h-9 w-9">
                    {r.reviewer?.avatar_url && <AvatarImage src={r.reviewer.avatar_url} />}
                    <AvatarFallback>{initials}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">
                          {r.reviewer?.full_name || t("common_user")}
                        </span>
                        <Stars value={r.rating} size={12} />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {new Date(r.created_at).toLocaleDateString()}
                        </span>
                        {canDelete && (
                          <Button
                            aria-label={t("delete")}
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => remove(r.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    </div>
                    {r.comment && <p className="mt-1 whitespace-pre-wrap text-sm">{r.comment}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">{t("rev_none")}</p>
        )}
      </CardContent>
    </Card>
  );
}

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          style={{ width: size, height: size }}
          className={
            n <= Math.round(value) ? "fill-warning text-warning-ink" : "text-muted-foreground"
          }
        />
      ))}
    </div>
  );
}
