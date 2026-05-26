import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Home } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Variant = "inline" | "floating" | "compact";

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

function useHomeTarget(): string {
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

export function BackAndHomeNav({
  variant = "floating",
  className = "",
}: {
  variant?: Variant;
  className?: string;
}) {
  const router = useRouter();
  const location = useLocation();
  const { lang } = useI18n();
  const home = useHomeTarget();

  const path = location.pathname;
  const isRtl = lang === "ar";
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  const labelBack = isRtl ? "رجوع" : "Retour";
  const labelHome = isRtl ? "الرئيسية" : "Accueil";

  const isAtHome = path === home;
  const onAuthRoute =
    path === "/" ? false : HIDDEN_PREFIXES.some((p) => path.startsWith(p));

  if (variant === "floating") {
    // Hide on auth routes and on the home target itself (no need to offer Home there)
    if (onAuthRoute) return null;
    if (path === "/" && home === "/") return null;
    if (isAtHome) return null;
  }

  const handleBack = () => {
    // TanStack Router exposes history; fallback to home if nothing to go back to
    const canGoBack = typeof window !== "undefined" && window.history.length > 1;
    if (canGoBack) {
      router.history.back();
    } else {
      router.navigate({ to: home });
    }
  };

  if (variant === "floating") {
    return (
      <div
        className={cn(
          "fixed bottom-20 end-4 z-30 flex items-center gap-1 rounded-full bg-background/95 p-1 shadow-lg ring-1 ring-border backdrop-blur md:bottom-4 no-print",
          className,
        )}
      >
        <button
          type="button"
          onClick={handleBack}
          aria-label={labelBack}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BackIcon className="h-4 w-4" />
          <span className="hidden sm:inline">{labelBack}</span>
        </button>
        <span className="h-5 w-px bg-border" aria-hidden="true" />
        <Link
          to={home}
          aria-label={labelHome}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Home className="h-4 w-4" />
          <span className="hidden sm:inline">{labelHome}</span>
        </Link>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className={cn("flex items-center gap-0.5", className)}>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleBack}
          aria-label={labelBack}
        >
          <BackIcon className="h-4 w-4" />
        </Button>
        {!isAtHome && (
          <Button asChild variant="ghost" size="icon" aria-label={labelHome}>
            <Link to={home}>
              <Home className="h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>
    );
  }

  // inline
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button type="button" variant="ghost" size="sm" onClick={handleBack}>
        <BackIcon className="h-4 w-4" />
        <span>{labelBack}</span>
      </Button>
      {!isAtHome && (
        <Button asChild variant="ghost" size="sm">
          <Link to={home}>
            <Home className="h-4 w-4" />
            <span>{labelHome}</span>
          </Link>
        </Button>
      )}
    </div>
  );
}
