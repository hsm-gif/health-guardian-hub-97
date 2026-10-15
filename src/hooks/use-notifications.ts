import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// In-app notifications of the signed-in user (row-level security keeps each
// user to their own rows). Shared by the bell and the /notifications page.
export type NotificationRow = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  title_key: string | null;
  body_key: string | null;
  params: unknown;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

const KEY = ["notifications"] as const;
const REFRESH_MS = 60_000;

export function useNotifications(userId: string | undefined) {
  return useQuery({
    queryKey: [...KEY, userId],
    enabled: !!userId,
    refetchInterval: REFRESH_MS,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, kind, title, body, title_key, body_key, params, link, read_at, created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as NotificationRow[];
    },
  });
}

export function useUnreadNotifications(userId: string | undefined): number {
  const { data } = useNotifications(userId);
  return (data ?? []).filter((n) => !n.read_at).length;
}

/** Marks one notification, or all unread ones when `id` is omitted, as read. */
export function useMarkNotificationsRead(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id?: string) => {
      let q = supabase.from("notifications").update({ read_at: new Date().toISOString() });
      q = id ? q.eq("id", id) : q.is("read_at", null);
      const { error } = await q;
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [...KEY, userId] }),
  });
}
