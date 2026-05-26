import { useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const HIDDEN_PREFIXES = [
  "/login",
  "/signup",
  "/supplier-signup",
  "/forgot-password",
  "/reset-password",
  "/mfa-challenge",
  "/verify-prescription",
  "/account/frozen",
  "/teleconsultation/",
];

// Routes considered "root" per role — no Back button needed there
const ROOT_PATHS = new Set<string>([
  "/",
  "/admin",
  "/dashboard",
  "/patient",
  "/lab",
  "/shop",
  "/profile",
]);

function useHomeFallback(): string {
  const { user, isPlatformAdmin, isClinicAdmin, isDoctor, isPatient, isLab, isSupplier } =
    useAuth();
  if (!user) return "/";
  if (isPlatformAdmin && !isClinicAdmin && !isDoctor && !isLab && !isSupplier) return "/admin";
  if (isClinicAdmin || isDoctor) return "/dashboard";
  if (isPatient) return "/patient";
  if (isLab) return "/lab";
  if (isSupplier) return "/shop";
  return "/profile";
}

/**
 * Single, role-agnostic Back button.
 * Home is reached via the app logo (always → "/") and the role's "Accueil"
 * nav item, so we deliberately do NOT render a Home button here to avoid
 * the triple-button redundancy seen across the platform.
 */
export function BackAndHomeNav({ className = "" }: { className?: string }) {
  const router = useRouter();
  const location = useLocation();
  const { lang } = useI18n();
  const fallback = useHomeFallback();

  const path = location.pathname;
  const isRtl = lang === "ar";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const labelBack = isRtl ? "رجوع" : "Retour";

  if (HIDDEN_PREFIXES.some((p) => path.startsWith(p))) return null;
  if (ROOT_PATHS.has(path)) return null;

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
      aria-label={labelBack}
      className={cn("gap-1.5", className)}
    >
      <BackIcon className="h-4 w-4" />
      <span className="hidden sm:inline">{labelBack}</span>
    </Button>
  );
}
