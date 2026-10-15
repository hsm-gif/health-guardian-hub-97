import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

/**
 * Saves the language the signed-in user displays the app in
 * (profiles.ui_language), so that SMS reach them in that language (É10).
 * Written once per language change, not on every visit.
 */
export function LanguageSync() {
  const { user } = useAuth();
  const { lang, ready } = useI18n();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !ready) return;
    const key = `medilink-ui-language:${userId}`;
    try {
      if (localStorage.getItem(key) === lang) return;
    } catch {
      // storage unavailable: write anyway
    }
    supabase
      .from("profiles")
      .update({ ui_language: lang })
      .eq("id", userId)
      .then(({ error }) => {
        if (error) return;
        try {
          localStorage.setItem(key, lang);
        } catch {
          // ignore
        }
      });
  }, [userId, lang, ready]);

  return null;
}
