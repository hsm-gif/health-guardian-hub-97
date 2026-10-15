import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Trash2, UserPlus, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, fmt } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InviteDialog } from "@/components/common/InviteDialog";

// Doctor: delegate the agenda, availability and queue to a secretary
// (É5 / 3.6). The secretary never sees the medical record.
export const Route = createFileRoute("/_authenticated/settings/assistants")({
  component: AssistantsPage,
});

const ERRORS: Record<string, string> = {
  user_not_found: "sec_err_not_found",
  self: "sec_err_self",
  not_eligible: "sec_err_not_eligible",
  forbidden: "sec_err_forbidden",
};

function AssistantsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  // No account yet for this address: offer an invitation by e-mail.
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);

  const { data: links, isLoading } = useQuery({
    queryKey: ["my-assistants"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_secretariat_links");
      if (error) throw error;
      return data ?? [];
    },
  });
  const mine = (links ?? []).filter((l) => l.doctor_id === user?.id);

  const errorText = (message: string) => {
    const code = Object.keys(ERRORS).find((k) => message.includes(k));
    return code ? t(ERRORS[code]) : message;
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    const { error } = await supabase.rpc("add_assistant_by_email", { _email: email.trim() });
    setBusy(false);
    if (error?.message.includes("user_not_found")) return setInviteEmail(email.trim());
    if (error) return toast.error(errorText(error.message));
    toast.success(t("sec_added"));
    setEmail("");
    qc.invalidateQueries({ queryKey: ["my-assistants"] });
  };

  const remove = async (assistantId: string, name: string | null) => {
    if (!confirm(fmt(t("sec_confirm_remove"), { name: name ?? "" }))) return;
    const { error } = await supabase.rpc("remove_assistant", { _assistant_id: assistantId });
    if (error) return toast.error(errorText(error.message));
    qc.invalidateQueries({ queryKey: ["my-assistants"] });
  };

  return (
    <div className="container mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <Users className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("nav_assistants")}</h1>
          <p className="text-sm text-muted-foreground">{t("sec_intro")}</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("sec_add")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("sec_email_ph")}
              aria-label={t("common_email")}
            />
            <Button type="submit" disabled={busy}>
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {t("common_add")}
            </Button>
          </form>
          <p className="mt-2 text-xs text-muted-foreground">{t("sec_add_hint")}</p>
          <InviteDialog
            key={inviteEmail ?? ""}
            open={inviteEmail !== null}
            onOpenChange={(o) => !o && setInviteEmail(null)}
            roles={["assistant"]}
            defaultEmail={inviteEmail ?? ""}
            onInvited={() => {
              setEmail("");
              qc.invalidateQueries({ queryKey: ["my-assistants"] });
            }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("sec_list")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : mine.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("sec_none")}</p>
          ) : (
            mine.map((l) => (
              <div
                key={l.assistant_id}
                className="flex items-center justify-between gap-2 border-b pb-2"
              >
                <div>
                  <p className="font-medium">{l.assistant_name || l.assistant_email}</p>
                  {l.assistant_name && (
                    <p className="text-xs text-muted-foreground">{l.assistant_email}</p>
                  )}
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => remove(l.assistant_id, l.assistant_name || l.assistant_email)}
                  aria-label={t("sec_remove")}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-1 p-4 text-sm">
          <p className="font-medium">{t("sec_scope_title")}</p>
          <p className="text-muted-foreground">{t("sec_scope_yes")}</p>
          <p className="text-muted-foreground">{t("sec_scope_no")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
