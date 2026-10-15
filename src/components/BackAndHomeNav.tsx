import { useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { getRoleHome } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const HIDDEN_PREFIXES = [
  "/login",
  "/signup",
  "/supplier-signup",
  "/pharmacist-signup",
  "/forgot-password",
  "/reset-password",
  "/mfa-challenge",
  "/verify-prescription",
  "/account/frozen",
  "/teleconsultation/",
];

/**
 * Single, role-agnostic Back button. Falls back to the role's home when there
 * is no history (deep link). Hidden on the role home itself.
 * ArrowLeft is auto-mirrored in RTL by styles.css.
 */
export function BackAndHomeNav({ className = "" }: { className?: string }) {
  const router = useRouter();
  const { pathname } = useLocation();
  const { t } = useI18n();
  const { user, roles } = useAuth();
  const fallback = user ? getRoleHome(roles) : "/";

  if (pathname === fallback || pathname === "/") return null;
  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) return null;

  const handleBack = () => {
    const canGoBack = typeof window !== "undefined" && window.history.length > 1;
    if (canGoBack) {
      router.history.back();
    } else {
      router.navigate({ to: fallback });
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={handleBack}
      aria-label={t("nav_back")}
      className={cn("gap-1.5 px-2", className)}
    >
      <ArrowLeft className="h-4 w-4" />
      <span className="hidden sm:inline">{t("nav_back")}</span>
    </Button>
  );
}
