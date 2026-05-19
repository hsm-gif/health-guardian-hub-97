import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  verified?: boolean | null;
  size?: number;
  className?: string;
  title?: string;
};

/**
 * Blue verified badge (Twitter / Meta style).
 * Renders nothing when not verified.
 */
export function VerifiedBadge({
  verified,
  size = 16,
  className,
  title = "Identité vérifiée",
}: Props) {
  if (!verified) return null;
  return (
    <BadgeCheck
      aria-label={title}
      title={title}
      style={{ width: size, height: size }}
      className={cn(
        "inline-block shrink-0 fill-sky-500 text-white dark:text-background",
        className,
      )}
    />
  );
}
