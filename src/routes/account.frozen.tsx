import { createFileRoute, Link } from "@tanstack/react-router";
import { Lock, Mail, Phone, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { CONTACT } from "@/lib/contact-info";

export const Route = createFileRoute("/account/frozen")({
  component: FrozenPage,
  head: () => ({
    meta: [
      { title: "Compte en attente d'activation — MediLink" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function FrozenPage() {
  const { user } = useAuth();
  const { t } = useI18n();

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <Card className="max-w-xl w-full border-warning/40">
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-warning/15 text-warning">
            <Lock className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl">{t("frozen_title")}</CardTitle>
          <p className="text-muted-foreground">{t("frozen_desc")}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
            <a
              href={`mailto:${CONTACT.email}`}
              className="flex items-center gap-3 hover:text-primary"
            >
              <Mail className="h-5 w-5 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">{t("frozen_sales_email")}</p>
                <p className="font-medium">
                  <bdi>{CONTACT.email}</bdi>
                </p>
              </div>
            </a>
            <a href={CONTACT.phoneHref} className="flex items-center gap-3 hover:text-primary">
              <Phone className="h-5 w-5 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">{t("phone")}</p>
                <p className="font-medium">
                  <bdi>{CONTACT.phoneDisplay}</bdi>
                </p>
              </div>
            </a>
          </div>

          {user?.email && (
            <p className="text-xs text-muted-foreground text-center">
              {t("frozen_account_ref")} <span className="font-mono">{user.email}</span>
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button asChild className="flex-1">
              <Link to="/contact">
                <Mail className="h-4 w-4" />
                {t("frozen_contact_form")}
              </Link>
            </Button>
            <Button variant="outline" className="flex-1" onClick={signOut}>
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              {t("logout")}
            </Button>
          </div>

          <p className="text-xs text-muted-foreground text-center pt-2">{t("frozen_data_kept")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
