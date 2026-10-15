import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * Zellige lattice (eight-pointed stars and crosses) as a repeating SVG
 * pattern, laid behind brand areas only: landing, section headers, sign-in,
 * empty states. Never behind medical data or forms (docs/PLAN-V2.md, C.2).
 */
export function ZelligeBackground({
  className,
  opacity = 0.05,
  size = 64,
}: {
  className?: string;
  /** 0.03 to 0.06 per the design guide */
  opacity?: number;
  size?: number;
}) {
  const id = `zellige-${useId().replace(/:/g, "")}`;
  return (
    <svg
      className={cn("pointer-events-none absolute inset-0 h-full w-full text-ornament", className)}
      style={{ opacity }}
      aria-hidden="true"
    >
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1.2" transform={`scale(${size / 64})`}>
            {/* star at the centre of the tile */}
            <rect x="20" y="20" width="24" height="24" />
            <rect x="20" y="20" width="24" height="24" transform="rotate(45 32 32)" />
            {/* quarter stars at the corners make the lattice continuous */}
            <path d="M0 12 L12 0 M52 0 L64 12 M64 52 L52 64 M12 64 L0 52" />
            <path d="M32 0 V8 M32 56 V64 M0 32 H8 M56 32 H64" />
            <circle cx="32" cy="32" r="4" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
