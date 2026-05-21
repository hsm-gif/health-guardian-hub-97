import { cn } from "@/lib/utils";

/**
 * 8-point Andalusian star fused with a medical cross. Renders inline SVG so it
 * adapts to currentColor and can be tinted via parent classes.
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
      {/* outer star */}
      <path
        d="M24 2 L30 12 L42 12 L36 22 L42 32 L30 32 L24 42 L18 32 L6 32 L12 22 L6 12 L18 12 Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.08"
      />
      {/* inner geometric square */}
      <rect
        x="14"
        y="14"
        width="20"
        height="20"
        transform="rotate(45 24 24)"
        stroke="currentColor"
        strokeWidth="1.2"
        fill="none"
        opacity="0.7"
      />
      {/* medical cross */}
      <g fill={accent}>
        <rect x="21.5" y="15" width="5" height="18" rx="1" />
        <rect x="15" y="21.5" width="18" height="5" rx="1" />
      </g>
    </svg>
  );
}
