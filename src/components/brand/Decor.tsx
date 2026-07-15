import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Neutral decorative wrappers — modern replacements for the legacy Andalusian
 * ornaments. Kept as no-op-ish shells so existing markup keeps rendering
 * without the mauresque motifs.
 */

export function ZelligePattern(_props: {
  className?: string;
  opacity?: number;
  color?: string;
  size?: number;
}) {
  return null;
}

export function MoorishArch({
  children,
  className,
}: {
  children: ReactNode;
  variant?: "horseshoe" | "soft" | "tile";
  className?: string;
}) {
  return <div className={cn("overflow-hidden rounded-2xl", className)}>{children}</div>;
}

export function ArchMedicalMarquee({ className }: { className?: string }) {
  return <div className={cn("", className)} aria-hidden="true" />;
}
