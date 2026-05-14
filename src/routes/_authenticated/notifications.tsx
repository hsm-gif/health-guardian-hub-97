import { createFileRoute } from "@tanstack/react-router";
import { Bell } from "lucide-react";

export const Route = createFileRoute("/_authenticated/notifications")({
  component: NotificationsPage,
});

function NotificationsPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Notifications</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Vos alertes système et événements récents.
      </p>

      <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed bg-card p-10 text-center">
        <Bell className="h-10 w-10 text-muted-foreground" />
        <p className="mt-4 text-sm font-medium">Aucune notification</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Les notifications apparaîtront ici dès qu'un événement vous concerne.
        </p>
      </div>
    </div>
  );
}
