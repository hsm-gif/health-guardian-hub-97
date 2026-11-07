// Server side of in-app notifications (É10): one call per notification,
// stored with its translation key (src/lib/notifications.ts).
import frPack from "virtual:i18n-pack/fr";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { notificationRow, type NotificationInput } from "@/lib/notifications";
import { log } from "@/lib/log";

export async function sendNotification(input: NotificationInput): Promise<void> {
  const { error } = await supabaseAdmin
    .from("notifications")
    .insert(notificationRow(input, frPack));
  if (error) log.error("notification_failed", error.message, { key: input.titleKey });
}
