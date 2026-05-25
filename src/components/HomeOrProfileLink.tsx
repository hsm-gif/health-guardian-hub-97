import { Link, useLocation } from "@tanstack/react-router";
import { Home, UserCircle2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Variant = "inline" | "floating";

const HIDDEN_PREFIXES = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/mfa-challenge",
  "/profile",
];

export function HomeOrProfileLink({
  variant = "inline",
  className = "",
}: {
  variant?: Variant;
  className?: string;
}) {
  const { user } = useAuth();
  const location = useLocation();

  const isLoggedIn = !!user;
  const to = isLoggedIn ? "/profile" : "/";
  const label = isLoggedIn ? "Mon profil" : "Retour à l'accueil";
  const Icon = isLoggedIn ? UserCircle2 : Home;

  if (variant === "floating") {
    // Hide on home / auth / profile routes
    const path = location.pathname;
    if (path === "/" || HIDDEN_PREFIXES.some((p) => path.startsWith(p))) {
      return null;
    }
    return (
      <Link
        to={to}
        className={cn(
          "fixed bottom-4 end-4 z-30 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-lg ring-1 ring-primary/20 transition-all hover:scale-105 hover:shadow-xl no-print",
          className,
        )}
        aria-label={label}
      >
        <Icon className="h-4 w-4" />
        <span className="hidden sm:inline">{label}</span>
      </Link>
    );
  }

  return (
    <Button asChild variant="ghost" size="sm" className={className}>
      <Link to={to}>
        <Icon className="h-4 w-4" />
        <span>{label}</span>
      </Link>
    </Button>
  );
}
