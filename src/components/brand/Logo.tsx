import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Brand mark (É8): the "M" inscribed in an eight-pointed star (Rub el-Hizb),
 * in lapis. `mono` uses currentColor, for printed prescriptions.
 */
export function Logo({
  className,
  accent,
  mono = false,
}: {
  className?: string;
  accent?: string;
  mono?: boolean;
}) {
  // Unique per instance: the logo renders several times per page (sidebar, header, drawer).
  const gradientId = `logo-fill-${useId().replace(/:/g, "")}`;
  const fill = mono ? "currentColor" : `url(#${gradientId})`;
  return (
    <svg viewBox="0 0 48 48" className={cn("h-8 w-8", className)} aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={accent ?? "var(--primary)"} />
          <stop offset="100%" stopColor="oklch(0.42 0.1 220)" />
        </linearGradient>
      </defs>
      <rect x="8" y="8" width="32" height="32" rx="4" fill={fill} />
      <rect x="8" y="8" width="32" height="32" rx="4" fill={fill} transform="rotate(45 24 24)" />
      <path
        d="M16.5 30.5 V18 L24 25.5 L31.5 18 V30.5"
        stroke={mono ? "var(--background, white)" : "white"}
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx="24" cy="10" r="1.7" fill={mono ? "var(--background, white)" : "var(--gold)"} />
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
