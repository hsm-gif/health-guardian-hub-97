import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

// É7 / 4.6 — Notification preferences: whole categories of in-app
// notifications can be muted (filtered in the database). Platform and
// security notices are always delivered; SMS reminders follow the consent.
export const Route = createFileRoute("/_authenticated/settings/notifications")({
  component: NotificationSettingsPage,
});

const CATEGORIES = ["appointments", "health", "messages", "work", "community", "shop"] as const;

function NotificationSettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: muted, isLoading } = useQuery({
    queryKey: ["notification-preferences", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notification_preferences")
        .select("muted")
        .maybeSingle();
      if (error) throw error;
      return data?.muted ?? [];
    },
  });

  const toggle = async (category: string, enabled: boolean) => {
    const next = enabled
      ? (muted ?? []).filter((c) => c !== category)
      : [...new Set([...(muted ?? []), category])];
    qc.setQueryData(["notification-preferences", user?.id], next);
    const { error } = await supabase
      .from("notification_preferences")
      .upsert({ user_id: user!.id, muted: next, updated_at: new Date().toISOString() });
    if (error) {
      toast.error(error.message);
      qc.invalidateQueries({ queryKey: ["notification-preferences", user?.id] });
    }
  };

  return (
    <div className="container mx-auto max-w-2xl space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <BellRing className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">{t("np_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("np_intro")}</p>
        </div>
      </div>

      <Card>
        <CardContent className="divide-y p-0">
          {isLoading ? (
            <Loader2 className="m-4 h-5 w-5 animate-spin" />
          ) : (
            CATEGORIES.map((c) => (
              <div key={c} className="flex items-center justify-between gap-4 p-4">
                <div>
                  <Label htmlFor={`np-${c}`} className="text-base">
                    {t(`np_cat_${c}`)}
                  </Label>
                  <p className="text-sm text-muted-foreground">{t(`np_cat_${c}_desc`)}</p>
                </div>
                <Switch
                  id={`np-${c}`}
                  checked={!(muted ?? []).includes(c)}
                  onCheckedChange={(on) => toggle(c, on)}
                />
              </div>
            ))
          )}
          <div className="flex items-center justify-between gap-4 bg-muted/40 p-4">
            <div>
              <p className="text-base font-medium">{t("np_cat_platform")}</p>
              <p className="text-sm text-muted-foreground">{t("np_cat_platform_desc")}</p>
            </div>
            <Switch checked disabled aria-label={t("np_cat_platform")} />
          </div>
        </CardContent>
      </Card>

      <p className="text-sm text-muted-foreground">
        {t("np_sms_note")}{" "}
        <Link to="/settings/data" className="text-primary underline">
          {t("md_title")}
        </Link>
      </p>
    </div>
  );
}
