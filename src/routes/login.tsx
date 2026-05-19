import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { AppHeader } from "@/components/AppHeader";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setLoading(false);
    if (error || !data.user) {
      toast.error(error?.message ?? t("error"));
      return;
    }
    // Resolve role then route
    const uid = data.user.id;
    const [{ data: roleRows }, { data: profile }] = await Promise.all([
      supabase.from("user_roles").select("role").eq("user_id", uid),
      supabase
        .from("profiles")
        .select("must_change_password")
        .eq("id", uid)
        .maybeSingle(),
    ]);
    const roles = (roleRows ?? []).map((r) => r.role);
    if (profile?.must_change_password) {
      navigate({ to: "/change-password" });
      return;
    }
    if (roles.includes("platform_admin")) {
      navigate({ to: "/admin" });
      return;
    }
    if (roles.includes("clinic_admin") || roles.includes("doctor")) {
      navigate({ to: "/dashboard" });
      return;
    }
    if (roles.includes("lab_technician")) {
      navigate({ to: "/lab" });
      return;
    }
    if (roles.includes("supplier")) {
      navigate({ to: "/shop" });
      return;
    }
    if (roles.includes("patient")) {
      navigate({ to: "/patient" });
      return;
    }
    navigate({ to: "/dashboard" });
  };

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="container mx-auto px-4 py-12">
        <Card className="mx-auto max-w-md p-6">
          <h1 className="mb-6 text-2xl font-bold">{t("login")}</h1>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">{t("email")}</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="password">{t("password")}</Label>
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {t("sign_in")}
            </Button>
          </form>
          <p className="mt-3 text-center text-sm">
            <Link to="/forgot-password" className="text-primary underline">
              {t("forgot_password")}
            </Link>
          </p>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            {t("no_account")}{" "}
            <Link to="/signup" className="text-primary underline">
              {t("patient_signup")}
            </Link>
          </p>
          <p className="mt-1 text-center text-sm text-muted-foreground">
            <Link to="/supplier-signup" className="text-primary underline">
              Inscription fournisseur pharmaceutique
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
