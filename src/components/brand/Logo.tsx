import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Modern brand mark — geometric rounded square with an "M" glyph.
 * Uses the primary token so it inherits the current theme.
 */
export function Logo({
  className,
  accent,
}: {
  className?: string;
  accent?: string;
}) {
  // Unique per instance: the logo renders several times per page (sidebar, header, drawer).
  const gradientId = `logo-fill-${useId().replace(/:/g, "")}`;
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn("h-8 w-8", className)}
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={accent ?? "var(--primary)"} />
          <stop offset="100%" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="12" fill={`url(#${gradientId})`} />
      <path
        d="M13 34 V16 L24 27 L35 16 V34"
        stroke="white"
        strokeWidth="3.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="35" cy="34" r="2.25" fill="white" />
    </svg>
  );
}

export function Wordmark({
  className,
  size = "md",
  invert = false,
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  invert?: boolean;
}) {
  const sizes = {
    sm: { logo: "h-7 w-7", text: "text-base" },
    md: { logo: "h-9 w-9", text: "text-lg" },
    lg: { logo: "h-11 w-11", text: "text-2xl" },
  }[size];

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Logo className={sizes.logo} />
      <span
        className={cn(
          "font-display font-semibold tracking-tight leading-none",
          sizes.text,
          invert ? "text-white" : "text-foreground",
        )}
      >
        Medi<span className="text-primary">Link</span>
      </span>
    </span>
  );
}

/* Back-compat aliases so legacy imports keep working during migration. */
export const PlatformLogo = Logo;
export const BrandWordmark = Wordmark;
