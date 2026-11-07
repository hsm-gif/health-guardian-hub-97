import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Props = {
  verified?: boolean | null;
  size?: number;
  className?: string;
  title?: string;
};

/**
 * Gold verified badge (É8: muqarnas gold for distinctions). gold-ink keeps
 * the badge at 5.4:1 against the background, the check mark likewise.
 * Renders nothing when not verified.
 */
export function VerifiedBadge({ verified, size = 16, className, title }: Props) {
  // Hook before the early return (rules of hooks).
  const { t } = useI18n();
  if (!verified) return null;
  const label = title ?? t("verified_identity");
  return (
    <span role="img" title={label} aria-label={label} className="inline-flex shrink-0">
      <BadgeCheck
        style={{ width: size, height: size }}
        className={cn("inline-block shrink-0 fill-gold-ink text-background", className)}
      />
    </span>
  );
}
