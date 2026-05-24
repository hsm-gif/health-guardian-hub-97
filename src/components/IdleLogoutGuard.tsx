import { useNavigate } from "@tanstack/react-router";
import { useIdleLogout } from "@/hooks/use-idle-logout";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * Affiche un avertissement avant la déconnexion automatique pour inactivité.
 * Délai par défaut : 15 minutes, avertissement à T-60s.
 */
export function IdleLogoutGuard() {
  const { user, signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const { warning, remainingMs, stayActive } = useIdleLogout({
    enabled: !!user,
    timeoutMs: 15 * 60 * 1000,
    warningMs: 60 * 1000,
    onLogout: async () => {
      await signOut();
      navigate({ to: "/login" });
    },
  });

  const seconds = Math.max(0, Math.ceil(remainingMs / 1000));

  return (
    <AlertDialog open={warning}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t("idle_warning_title") || "Session bientôt expirée"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {(t("idle_warning_body") ||
              "Vous serez déconnecté dans {seconds} secondes pour inactivité.")
              .replace("{seconds}", String(seconds))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            onClick={async () => {
              await signOut();
              navigate({ to: "/login" });
            }}
          >
            {t("logout") || "Se déconnecter"}
          </AlertDialogCancel>
          <AlertDialogAction onClick={stayActive}>
            {t("idle_stay_signed_in") || "Rester connecté"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
