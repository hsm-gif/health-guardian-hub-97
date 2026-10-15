import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Horseshoe arch (arc outrepassé) frame for brand cards and images: the top
 * is a half-ellipse slightly wider than the opening, as in Cordoba.
 */
export function ArchFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("relative overflow-hidden border border-border bg-card", className)}
      style={{
        borderRadius: "50% 50% var(--radius) var(--radius) / 34% 34% var(--radius) var(--radius)",
      }}
    >
      {children}
    </div>
  );
}

/** Outline of a horseshoe arch, for icons and empty states. */
export function ArchOutline({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 100" className={cn("h-10 w-8", className)} aria-hidden="true">
      <path
        d="M10 98 V46 A30 30 0 1 1 70 46 V98"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M22 98 V50 A18 18 0 1 1 58 50 V98"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
