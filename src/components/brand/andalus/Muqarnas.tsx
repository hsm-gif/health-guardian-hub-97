import { useId } from "react";
import { cn } from "@/lib/utils";

/** Muqarnas frieze: a row of small arches, used as a section separator. */
export function MuqarnasDivider({ className }: { className?: string }) {
  const id = `muqarnas-${useId().replace(/:/g, "")}`;
  return (
    <svg className={cn("h-3 w-full text-ornament opacity-40", className)} aria-hidden="true">
      <defs>
        <pattern id={id} width="24" height="12" patternUnits="userSpaceOnUse">
          <path
            d="M0 12 V7 A6 6 0 0 1 12 7 V12 M12 12 V7 A6 6 0 0 1 24 7 V12"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="12" cy="2.5" r="1.2" fill="currentColor" />
        </pattern>
      </defs>
      <rect width="100%" height="12" fill={`url(#${id})`} />
    </svg>
  );
}
