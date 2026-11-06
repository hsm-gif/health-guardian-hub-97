import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n, useOptionalI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Spinner for full-screen gates; skeleton rows for in-page loading. */
export function LoadingState({
  fullScreen = false,
  rows = 0,
  label,
  className,
}: {
  fullScreen?: boolean;
  /** When > 0, renders skeleton rows instead of a spinner. */
  rows?: number;
  label?: string;
  className?: string;
}) {
  // Also the router's default pending screen, which may render above the
  // providers: no translation there, only the spinner.
  const i18n = useOptionalI18n();
  const text = label ?? i18n?.t("state_loading");
  if (rows > 0) {
    return (
      <div className={cn("space-y-3", className)} role="status" aria-busy="true" aria-label={text}>
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full rounded-lg" />
        ))}
      </div>
    );
  }
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex items-center justify-center gap-2 text-sm text-muted-foreground",
        fullScreen ? "min-h-screen" : "py-16",
        className,
      )}
    >
      <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
      {text && <span>{text}</span>}
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div
      className={cn("flex flex-col items-center justify-center gap-3 py-10 text-center", className)}
    >
      {/* Horseshoe-arch niche (É8): empty states are a brand area. */}
      <div
        className="flex h-16 w-14 items-center justify-center bg-primary/10 pt-1 text-primary"
        style={{ borderRadius: "50% 50% 0.6rem 0.6rem / 40% 40% 0.6rem 0.6rem" }}
      >
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="font-medium">{title ?? t("state_empty_title")}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <div
      data-page-state="error"
      role="alert"
      className={cn("flex flex-col items-center justify-center gap-3 py-12 text-center", className)}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <p className="font-medium">{title ?? t("state_error_title")}</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {description ?? t("state_error_desc")}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t("state_retry")}
        </Button>
      )}
    </div>
  );
}
