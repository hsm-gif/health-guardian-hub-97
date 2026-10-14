import { AdSlot } from "@/components/ads/AdSlot";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Variant = "banner" | "card" | "sidebar";

export function BlogAdBlock({
  variant = "banner",
  surface = "feed",
  keywords,
  className = "",
}: {
  variant?: Variant;
  surface?: "feed" | "sidebar" | "search" | "waiting_room";
  keywords?: string[];
  className?: string;
}) {
  const { t } = useI18n();
  const wrapperClass =
    variant === "banner"
      ? "my-8 rounded-lg border border-dashed border-border bg-muted/30 p-4"
      : variant === "sidebar"
        ? "my-4 rounded-lg border border-dashed border-border bg-muted/30 p-3"
        : "rounded-lg border border-dashed border-border bg-muted/30 p-3";

  const slotClass =
    variant === "banner"
      ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      : variant === "sidebar"
        ? ""
        : "";

  return (
    <div className={cn(wrapperClass, className)} role="complementary" aria-label={t("nav_ads")}>
      <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
        <span>{t("nav_ads")}</span>
        <span className="rounded-sm bg-muted px-1.5 py-0.5">{t("ad_sponsored")}</span>
      </div>
      <AdSlot
        surface={surface}
        count={variant === "banner" ? 3 : 1}
        keywords={keywords}
        className={slotClass}
      />
    </div>
  );
}
