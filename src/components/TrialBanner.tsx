import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Clock, Mail } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

type TrialInfo = {
  account_status: "trialing" | "active" | "frozen" | null;
  trial_ends_at: string | null;
};

export function TrialBanner() {
  const { user } = useAuth();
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
    <div className="bg-amber-500/10 border-b border-amber-500/30 text-amber-900 dark:text-amber-200">
      <div className="container mx-auto px-4 py-2 flex items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4" />
          <span>
            Essai gratuit — <strong>{days}</strong> jour{days > 1 ? "s" : ""} restant
            {days > 1 ? "s" : ""}.
          </span>
        </div>
        <Link
          to="/contact"
          className="inline-flex items-center gap-1 underline hover:no-underline whitespace-nowrap"
        >
          <Mail className="h-4 w-4" />
          Activer mon compte
        </Link>
      </div>
    </div>
  );
}
