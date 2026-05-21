import { cn } from "@/lib/utils";

/**
 * MediLink — Monogramme kufique carré "ML".
 * Construit sur une grille orthogonale stricte (style kufic carré),
 * traits d'épaisseur constante, point d'accent en laiton.
 */
export function PlatformLogo({
  className,
  accent = "var(--brass)",
}: {
  className?: string;
  accent?: string;
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn("h-8 w-8", className)}
      aria-hidden="true"
      fill="none"
    >
      {/* Cartouche zellige */}
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="3"
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="1.25"
        fill="currentColor"
        fillOpacity="0.04"
      />

      {/* M kufique carré — 3 piliers reliés en haut */}
      <g fill="currentColor">
        {/* pilier gauche */}
        <rect x="8" y="10" width="5" height="22" />
        {/* barre haute */}
        <rect x="8" y="10" width="20" height="5" />
        {/* pilier central (court) */}
        <rect x="17" y="15" width="5" height="10" />
        {/* pilier droit du M */}
        <rect x="23" y="10" width="5" height="22" />
      </g>

      {/* L kufique carré */}
      <g fill="currentColor">
        {/* pilier vertical */}
        <rect x="33" y="10" width="5" height="22" />
        {/* base horizontale */}
        <rect x="33" y="27" width="11" height="5" />
      </g>

      {/* Sol commun — ligne fine évoquant la kasra */}
      <rect
        x="8"
        y="36"
        width="36"
        height="1.5"
        fill="currentColor"
        fillOpacity="0.45"
      />

      {/* Point d'accent kufique (i-jīm) en laiton */}
      <rect x="40" y="38.5" width="4" height="4" fill={accent} />
    </svg>
  );
}

/**
 * Wordmark complet : logo + "MediLink" en kufic, "Medi" lapis + "Link" laiton.
 */
export function BrandWordmark({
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
      <PlatformLogo
        className={cn(
          sizes.logo,
          invert ? "text-white" : "text-[color:var(--lapis-ink)]",
        )}
        accent="var(--brass)"
      />
      <span
        className={cn(
          "font-kufic font-semibold tracking-tight leading-none",
          sizes.text,
        )}
      >
        <span className={invert ? "text-white" : "text-[color:var(--lapis-ink)]"}>
          Medi
        </span>
        <span className="text-[color:var(--brass-ink)]">Link</span>
      </span>
    </span>
  );
}
