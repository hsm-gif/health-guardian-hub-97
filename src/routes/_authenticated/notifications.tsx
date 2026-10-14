import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">{t("nav_notifications")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {t("notif_subtitle")}
      </p>

      <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed bg-card p-10 text-center">
        <Bell className="h-10 w-10 text-muted-foreground" />
        <p className="mt-4 text-sm font-medium">{t("notif_empty")}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {t("notif_empty_desc")}
        </p>
      </div>
    </div>
  );
}
