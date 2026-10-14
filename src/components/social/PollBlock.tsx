import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Loader2, BarChart3, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getPollResults, votePoll } from "@/lib/social-polls.functions";
import { useI18n, fmt } from "@/lib/i18n";

function timeLeft(closesAt: string, t: (key: string) => string): string {
  const ms = new Date(closesAt).getTime() - Date.now();
  if (ms <= 0) return t("poll_ended");
  const m = Math.floor(ms / 60000);
  if (m < 60) return fmt(t("poll_left_min"), { n: m });
  const h = Math.floor(m / 60);
  if (h < 24) return fmt(t("poll_left_h"), { n: h });
  const d = Math.floor(h / 24);
  return fmt(t("poll_left_d"), { n: d });
}

export function PollBlock({ postId }: { postId: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchResults = useServerFn(getPollResults);
  const submitVote = useServerFn(votePoll);
  const [selected, setSelected] = useState<string[]>([]);

  const q = useQuery({
    queryKey: ["poll", postId],
    queryFn: () => fetchResults({ data: { post_id: postId } }),
  });

  const mutation = useMutation({
    mutationFn: (option_ids: string[]) =>
      submitVote({ data: { post_id: postId, option_ids } }),
    onSuccess: () => {
      setSelected([]);
      qc.invalidateQueries({ queryKey: ["poll", postId] });
      toast.success(t("poll_voted"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (q.isLoading) {
    return (
      <div className="mt-3 flex items-center gap-2 rounded-lg border p-3 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("poll_loading")}
      </div>
    );
  }
  if (!q.data) return null;

  const { poll, results, my_vote } = q.data;
  const total = results.reduce((s, r) => s + Number(r.votes), 0);
  const closed = new Date(poll.closes_at).getTime() <= Date.now();
  const hasVoted = my_vote.length > 0;
  const showResults = hasVoted || closed;

  const toggle = (id: string) => {
    if (poll.allow_multiple) {
      setSelected((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
      );
    } else {
      setSelected([id]);
    }
  };

  return (
    <div className="mt-3 rounded-lg border p-3 space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium">
        <BarChart3 className="h-4 w-4 text-primary" />
        <span className="flex-1">{poll.question}</span>
        {poll.allow_multiple && (
          <span className="text-[10px] text-muted-foreground">{t("poll_multiple_lc")}</span>
        )}
      </div>

      <div className="space-y-1.5">
        {results.map((opt) => {
          const pct = total === 0 ? 0 : Math.round((Number(opt.votes) / total) * 100);
          const mine = my_vote.includes(opt.option_id);
          if (showResults) {
            return (
              <div key={opt.option_id} className="relative overflow-hidden rounded-md border">
                <div
                  className={cn(
                    "absolute inset-y-0 left-0",
                    mine ? "bg-primary/20" : "bg-muted",
                  )}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center justify-between px-3 py-1.5 text-sm">
                  <span className="flex items-center gap-1.5">
                    {mine && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                    {opt.label}
                  </span>
                  <span className="tabular-nums text-xs text-muted-foreground">
                    {pct}% · {opt.votes}
                  </span>
                </div>
              </div>
            );
          }
          const isSel = selected.includes(opt.option_id);
          return (
            <button
              key={opt.option_id}
              type="button"
              onClick={() => toggle(opt.option_id)}
              className={cn(
                "w-full rounded-md border px-3 py-1.5 text-start text-sm transition-colors hover:bg-accent",
                isSel && "border-primary bg-primary/5",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {fmt(t(total > 1 ? "poll_votes_many" : "poll_votes_one"), { n: total })} · {closed ? t("poll_ended") : fmt(t("poll_remaining"), { time: timeLeft(poll.closes_at, t) })}
        </span>
        {!showResults && (
          <Button
            size="sm"
            disabled={selected.length === 0 || mutation.isPending}
            onClick={() => mutation.mutate(selected)}
          >
            {mutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t("poll_vote")}
          </Button>
        )}
      </div>
    </div>
  );
}
