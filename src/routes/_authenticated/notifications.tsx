import { createFileRoute, Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/common/PageStates";
import {
  useMarkNotificationsRead,
  useNotifications,
  type NotificationRow,
} from "@/hooks/use-notifications";
import { useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { fmt, useI18n } from "@/lib/i18n";
import { renderNotification } from "@/lib/notifications";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { data, isLoading } = useNotifications(user?.id);
  const markRead = useMarkNotificationsRead(user?.id);
  const items = data ?? [];
  const unread = items.filter((n) => !n.read_at).length;
  // Keys missing from the dictionary fall back to the stored French text.
  const lookup = (key: string) => {
    const v = t(key);
    return v === key ? undefined : v;
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("nav_notifications")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {unread > 0 ? fmt(t("notif_unread_n"), { n: unread }) : t("notif_subtitle")}
          </p>
        </div>
        {unread > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => markRead.mutate(undefined)}
            disabled={markRead.isPending}
          >
            <CheckCheck className="me-1 h-4 w-4" aria-hidden="true" />
            {t("notif_mark_all_read")}
          </Button>
        )}
      </div>

      {isLoading ? (
        <LoadingState className="mt-8" />
      ) : items.length === 0 ? (
        <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed bg-card p-10 text-center">
          <Bell className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <p className="mt-4 text-sm font-medium">{t("notif_empty")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("notif_empty_desc")}</p>
        </div>
      ) : (
        <ul className="mt-6 divide-y rounded-xl border bg-card">
          {items.map((n) => (
            <NotificationItem
              key={n.id}
              n={n}
              text={renderNotification(n, lookup, lang)}
              date={formatDateTime(n.created_at, lang)}
              openLabel={t("notif_open")}
              onRead={() => !n.read_at && markRead.mutate(n.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function NotificationItem({
  n,
  text,
  date,
  openLabel,
  onRead,
}: {
  n: NotificationRow;
  text: { title: string; body: string | null };
  date: string;
  openLabel: string;
  onRead: () => void;
}) {
  const unread = !n.read_at;
  const content = (
    <>
      <span
        className={cn(
          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
          unread ? "bg-primary" : "bg-transparent",
        )}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm", unread ? "font-semibold" : "font-medium")}>
          {text.title}
        </span>
        {text.body && (
          <span className="mt-0.5 block break-words text-sm text-muted-foreground">
            {text.body}
          </span>
        )}
        <span className="mt-1 block text-xs text-muted-foreground">{date}</span>
      </span>
    </>
  );
  return (
    <li>
      {n.link ? (
        <Link
          to={n.link}
          onClick={onRead}
          className="flex gap-3 p-4 hover:bg-muted/50 focus-visible:bg-muted/50"
          title={openLabel}
        >
          {content}
        </Link>
      ) : (
        <button type="button" onClick={onRead} className="flex w-full gap-3 p-4 text-start">
          {content}
        </button>
      )}
    </li>
  );
}
