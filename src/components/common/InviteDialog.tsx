import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { inviteUser } from "@/lib/invitations.functions";
import type { InviteRole } from "@/lib/invitation-rules";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Invitation by e-mail (É5 / 3.7). The server checks who may invite whom.
const ERRORS: Record<string, string> = {
  forbidden: "inv_err_forbidden",
  self: "inv_err_self",
  clinic_required: "inv_err_clinic",
};

export function InviteDialog({
  open,
  onOpenChange,
  roles,
  clinicId,
  defaultEmail = "",
  onInvited,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Roles this inviter may choose (see invitation-rules.ts). */
  roles: readonly InviteRole[];
  clinicId?: string;
  defaultEmail?: string;
  onInvited?: () => void;
}) {
  const { t } = useI18n();
  const inviteFn = useServerFn(inviteUser);
  const [email, setEmail] = useState(defaultEmail);
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<InviteRole>(roles[0]);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    try {
      const r = await inviteFn({
        data: { email: email.trim(), fullName: fullName.trim() || undefined, role, clinicId },
      });
      toast.success(r.status === "sent" ? t("inv_sent") : t("inv_existing"));
      setEmail("");
      setFullName("");
      onInvited?.();
      onOpenChange(false);
    } catch (err) {
      const message = (err as Error).message;
      const code = Object.keys(ERRORS).find((k) => message.includes(k));
      toast.error(code ? t(ERRORS[code]) : message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" /> {t("inv_title")}
          </DialogTitle>
          <DialogDescription>{t("inv_intro")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label htmlFor="inv-email">{t("common_email")}</Label>
            <Input
              id="inv-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="inv-name">{t("common_name")}</Label>
            <Input id="inv-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          {roles.length > 1 && (
            <div>
              <Label>{t("inv_role")}</Label>
              <Select value={role} onValueChange={(v) => setRole(v as InviteRole)}>
                <SelectTrigger aria-label={t("inv_role")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r} value={r}>
                      {t(`inv_role_${r}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            {t("inv_send")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
