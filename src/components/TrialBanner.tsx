import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clock, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

type TrialInfo = {
  account_status: "trialing" | "active" | "frozen" | null;
  trial_ends_at: string | null;
};

export function TrialBanner() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [info, setInfo] = useState<TrialInfo | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("account_status, trial_ends_at")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => setInfo(data as TrialInfo | null));
  }, [user]);

  if (!info || info.account_status !== "trialing" || !info.trial_ends_at) return null;

  const remainingMs = new Date(info.trial_ends_at).getTime() - Date.now();
  const days = Math.max(0, Math.ceil(remainingMs / (1000 * 60 * 60 * 24)));

  return (
    <div className="border-b border-warning/40 bg-warning/15 text-foreground">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-2 text-sm">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-warning" />
          <span>
            {t("trial_label")} — <strong>{days}</strong>{" "}
            {t(days > 1 ? "trial_days_left" : "trial_day_left")}
          </span>
        </div>
        <Link
          to="/contact"
          className="inline-flex items-center gap-1 underline hover:no-underline whitespace-nowrap"
        >
          <Mail className="h-4 w-4" />
          {t("trial_activate")}
        </Link>
      </div>
    </div>
  );
}
