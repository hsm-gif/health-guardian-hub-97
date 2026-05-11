import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/change-password")({
  component: ChangePasswordPage,
});

function ChangePasswordPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { user, mustChangePassword, refreshRoles, primaryRole } = useAuth();

  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 8) {
      toast.error(t("password_too_short"));
      return;
    }
    if (pwd !== confirm) {
      toast.error(t("password_mismatch"));
      return;
    }
    setLoading(true);
    try {
      if (!user) throw new Error(t("error"));

      const { error: passwordError } = await supabase.auth.updateUser({
        password: pwd,
      });
      if (passwordError) throw passwordError;

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ must_change_password: false })
        .eq("id", user.id);
      if (profileError) throw profileError;

      await refreshRoles();
      toast.success(t("password_changed"));
      navigate({ to: primaryRole === "patient" ? "/patient" : "/dashboard" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(msg || t("error"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="mx-auto max-w-md p-6">
        <h1 className="mb-2 text-2xl font-bold">{t("change_password_now")}</h1>
        {mustChangePassword && (
          <p className="mb-4 rounded-md bg-yellow-50 p-3 text-sm text-yellow-900 dark:bg-yellow-950 dark:text-yellow-200">
            {t("must_change_password")}
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="newpwd">{t("new_password")}</Label>
            <Input
              id="newpwd"
              type="password"
              minLength={8}
              required
              value={pwd}
              onChange={(e) => setPwd(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="cpwd">{t("confirm_password")}</Label>
            <Input
              id="cpwd"
              type="password"
              minLength={8}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {t("save")}
          </Button>
        </form>
      </Card>
    </div>
  );
}
