import { cn } from "@/lib/utils";

/**
 * Rub el-Hizb, the eight-pointed star of Andalusian zellige. Decorative only.
 * `nodes` draws a dot on each point: the actors MediLink connects.
 */
export function RubElHizb({
  className,
  filled = false,
  nodes = false,
  strokeWidth = 2,
}: {
  className?: string;
  filled?: boolean;
  nodes?: boolean;
  strokeWidth?: number;
}) {
  return (
    <svg viewBox="0 0 100 100" className={cn("h-8 w-8", className)} aria-hidden="true">
      <rect
        x="17"
        y="17"
        width="66"
        height="66"
        rx="3"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      <rect
        x="17"
        y="17"
        width="66"
        height="66"
        rx="3"
        transform="rotate(45 50 50)"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={strokeWidth}
      />
      {!filled && (
        <circle
          cx="50"
          cy="50"
          r="14"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
        />
      )}
      {nodes &&
        Array.from({ length: 8 }, (_, i) => {
          const a = (Math.PI / 4) * i - Math.PI / 2;
          return (
            <circle
              key={i}
              cx={50 + 47 * Math.cos(a)}
              cy={50 + 47 * Math.sin(a)}
              r="3.5"
              fill="currentColor"
            />
          );
        })}
    </svg>
  );
}
