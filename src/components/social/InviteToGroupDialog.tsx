import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Search, UserPlus, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { inviteToGroup } from "@/lib/social-groups.functions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useI18n, fmt } from "@/lib/i18n";

export function InviteToGroupDialog({
  open,
  onOpenChange,
  groupId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  groupId: string;
}) {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<
    Record<string, { full_name: string | null; avatar_url: string | null }>
  >({});
  const qc = useQueryClient();
  const invite = useServerFn(inviteToGroup);

  const searchQuery = useQuery({
    queryKey: ["invite_search", q],
    enabled: q.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("public_profiles")
        .select("id, full_name, avatar_url, specialty")
        .ilike("full_name", `%${q.trim()}%`)
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const mutation = useMutation({
    mutationFn: () => invite({ data: { group_id: groupId, user_ids: Object.keys(selected) } }),
    onSuccess: (r) => {
      toast.success(
        r.invited > 0
          ? fmt(t(r.invited > 1 ? "inv_sent_many" : "inv_sent_one"), { n: r.invited })
          : t("inv_none_new"),
      );
      qc.invalidateQueries({ queryKey: ["social_group_invites", groupId] });
      setSelected({});
      setQ("");
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const selectedIds = Object.keys(selected);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("grp_invite_title")}</DialogTitle>
          <DialogDescription>{t("inv_desc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("inv_search")}
              className="ps-9"
              autoFocus
            />
          </div>

          {selectedIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    const { [id]: _, ...rest } = selected;
                    setSelected(rest);
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-1 text-xs"
                >
                  <span className="max-w-[140px] truncate">
                    {selected[id].full_name ?? t("cm_member")}
                  </span>
                  <span className="text-muted-foreground">×</span>
                </button>
              ))}
            </div>
          )}

          <div className="max-h-80 space-y-1 overflow-y-auto">
            {q.trim().length < 2 && (
              <p className="py-6 text-center text-xs text-muted-foreground">{t("inv_min_chars")}</p>
            )}
            {searchQuery.isLoading && (
              <div className="flex justify-center p-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            )}
            {(searchQuery.data ?? []).map((p) => {
              const isSel = !!selected[p.id];
              const init = (p.full_name ?? "M")
                .split(" ")
                .map((s) => s[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (isSel) {
                      const { [p.id]: _, ...rest } = selected;
                      setSelected(rest);
                    } else {
                      setSelected({
                        ...selected,
                        [p.id]: { full_name: p.full_name, avatar_url: p.avatar_url },
                      });
                    }
                  }}
                  className="flex w-full items-center gap-3 rounded-md p-2 text-start hover:bg-accent"
                >
                  <Avatar className="h-9 w-9">
                    {p.avatar_url && <AvatarImage src={p.avatar_url} />}
                    <AvatarFallback>{init}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">
                      {p.full_name ?? t("cm_member")}
                    </div>
                    {p.specialty && (
                      <div className="truncate text-xs text-muted-foreground">{p.specialty}</div>
                    )}
                  </div>
                  {isSel && <Check className="h-4 w-4 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={selectedIds.length === 0 || mutation.isPending}
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            {t("common_send")} {selectedIds.length > 0 ? `(${selectedIds.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
