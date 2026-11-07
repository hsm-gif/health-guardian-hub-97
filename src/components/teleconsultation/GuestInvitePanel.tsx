import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Copy, Loader2, UserPlus, X } from "lucide-react";
import {
  createGuestInvite,
  listGuestInvites,
  revokeGuestInvite,
} from "@/lib/teleconsultation-guests.functions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export function GuestInvitePanel({
  teleconsultationId,
  open,
  onOpenChange,
}: {
  teleconsultationId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const createFn = useServerFn(createGuestInvite);
  const listFn = useServerFn(listGuestInvites);
  const revokeFn = useServerFn(revokeGuestInvite);

  const [guestName, setGuestName] = useState("");
  const [guestRole, setGuestRole] = useState<"family" | "translator" | "second_opinion" | "other">(
    "family",
  );
  const [ttlHours, setTtlHours] = useState(2);
  const [creating, setCreating] = useState(false);

  const { data, refetch } = useQuery({
    queryKey: ["tc-guest-invites", teleconsultationId],
    queryFn: () => listFn({ data: { teleconsultationId } }),
    enabled: open,
  });

  const invites = (data?.invites ?? []) as Array<{
    id: string;
    token: string;
    guest_name: string;
    guest_role: string;
    expires_at: string;
    revoked_at: string | null;
    used_at: string | null;
  }>;

  const handleCreate = async () => {
    if (!guestName.trim()) return;
    setCreating(true);
    try {
      await createFn({
        data: {
          teleconsultationId,
          guestName: guestName.trim(),
          guestRole,
          ttlHours,
        },
      });
      setGuestName("");
      toast.success(t("tc_invite_created"));
      refetch();
    } catch (e) {
      toast.error((e as Error).message ?? t("error"));
    } finally {
      setCreating(false);
    }
  };

  const copy = (token: string) => {
    const url = `${window.location.origin}/g/${token}`;
    navigator.clipboard.writeText(url);
    toast.success(t("link_copied"));
  };

  const handleRevoke = async (inviteId: string) => {
    await revokeFn({ data: { inviteId } });
    toast.success(t("tc_invite_revoked"));
    refetch();
  };

  const statusOf = (i: {
    revoked_at: string | null;
    used_at: string | null;
    expires_at: string;
  }) => {
    if (i.revoked_at)
      return { label: t("tc_invite_status_revoked"), variant: "destructive" as const };
    if (new Date(i.expires_at).getTime() < Date.now())
      return { label: t("tc_invite_status_expired"), variant: "secondary" as const };
    if (i.used_at) return { label: t("tc_invite_status_used"), variant: "default" as const };
    return { label: t("active"), variant: "default" as const };
  };

  const roleLabel: Record<string, string> = {
    family: t("tc_guest_family"),
    translator: t("tc_guest_translator"),
    second_opinion: t("tc_guest_second_opinion"),
    other: t("other"),
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4" /> {t("tc_invite_participant")}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 border-b pb-4">
          <div className="space-y-2">
            <Label htmlFor="guest-name">{t("tc_guest_name")}</Label>
            <Input
              id="guest-name"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder={t("tc_guest_name_placeholder")}
              maxLength={120}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>{t("tc_guest_role")}</Label>
              <Select value={guestRole} onValueChange={(v) => setGuestRole(v as typeof guestRole)}>
                <SelectTrigger aria-label={t("tc_guest_role")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="family">{t("tc_guest_family")}</SelectItem>
                  <SelectItem value="translator">{t("tc_guest_translator")}</SelectItem>
                  <SelectItem value="second_opinion">
                    {t("tc_guest_second_opinion_peer")}
                  </SelectItem>
                  <SelectItem value="other">{t("other")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ttl">{t("tc_invite_validity")}</Label>
              <Input
                id="ttl"
                type="number"
                min={1}
                max={48}
                value={ttlHours}
                onChange={(e) =>
                  setTtlHours(Math.max(1, Math.min(48, Number(e.target.value) || 2)))
                }
              />
            </div>
          </div>
          <Button
            onClick={handleCreate}
            disabled={creating || !guestName.trim()}
            className="w-full"
          >
            {creating && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("tc_invite_generate")}
          </Button>
          <p className="text-xs text-muted-foreground">{t("tc_invite_no_account")}</p>
        </div>

        <div className="space-y-2 max-h-72 overflow-y-auto">
          {invites.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">{t("tc_invite_none")}</p>
          ) : (
            invites.map((i) => {
              const s = statusOf(i);
              return (
                <div key={i.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{i.guest_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {roleLabel[i.guest_role] ?? i.guest_role} · {t("tc_expires_on")}{" "}
                      {formatDateTime(i.expires_at, lang)}
                    </div>
                  </div>
                  <Badge variant={s.variant}>{s.label}</Badge>
                  {s.label === "Actif" && (
                    <>
                      <Button
                        aria-label={t("a11y_copy")}
                        size="sm"
                        variant="outline"
                        onClick={() => copy(i.token)}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        aria-label={t("a11y_remove")}
                        size="sm"
                        variant="ghost"
                        onClick={() => handleRevoke(i.id)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
