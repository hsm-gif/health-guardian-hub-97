import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { AuthHeader } from "@/components/layout/PublicLayout";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "تعيين كلمة سر جديدة — العيادة" },
      { name: "description", content: "أدخل كلمة سر جديدة لحسابك" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Supabase auto-creates a recovery session from the URL hash on load.
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash.includes("type=recovery") || hash.includes("access_token=")) {
      setReady(true);
    } else {
      // If user landed here without a recovery token, still allow if there's a session
      supabase.auth.getSession().then(({ data }) => {
        setReady(!!data.session);
      });
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error(t("password_too_short"));
      return;
    }
    if (password !== confirm) {
      toast.error(t("password_mismatch"));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) {
      // Also clear must_change_password if set
      const { data: sess } = await supabase.auth.getSession();
      const uid = sess.session?.user.id;
      if (uid) {
        await supabase
          .from("profiles")
          .update({ must_change_password: false })
          .eq("id", uid);
      }
    }
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("password_changed"));
    navigate({ to: "/login" });
  };

  return (
    <div className="min-h-screen">
      <AuthHeader />
      <main className="container mx-auto px-4 py-12">
        <Card className="mx-auto max-w-md p-6">
          <h1 className="mb-6 text-2xl font-bold">{t("set_new_password")}</h1>
          {!ready ? (
            <p className="text-sm text-muted-foreground">
              {t("invalid_or_expired_link")}
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="password">{t("new_password")}</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="confirm">{t("confirm_password")}</Label>
                <Input
                  id="confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {t("save")}
              </Button>
            </form>
          )}
        </Card>
      </main>
    </div>
  );
}
