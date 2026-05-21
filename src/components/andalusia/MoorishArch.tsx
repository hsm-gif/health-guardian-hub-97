import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/**
 * Wrapper that gives its child a Moorish horseshoe-arch silhouette via heavy
 * top-rounding. Three variants for different scales.
 */
type Variant = "horseshoe" | "soft" | "tile";

const variants: Record<Variant, string> = {
  horseshoe: "rounded-t-[50%] rounded-b-2xl",
  soft: "rounded-t-[4rem] rounded-b-lg",
  tile: "rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md",
};

export function MoorishArch({
  children,
  variant = "soft",
  className,
}: {
  children: ReactNode;
  variant?: Variant;
  className?: string;
}) {
  return (
    <div className={cn("overflow-hidden", variants[variant], className)}>{children}</div>
  );
}
