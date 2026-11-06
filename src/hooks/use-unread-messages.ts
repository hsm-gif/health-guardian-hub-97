import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Unread messages across all conversations of `userId`, kept live via realtime. */
export function useUnreadMessages(userId: string | undefined): number {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!userId) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    const refresh = async () => {
      const { data: partsRaw } = await supabase
        .from("conversation_participants")
        .select("conversation_id, last_read_at")
        .eq("user_id", userId);
      const parts = (partsRaw ?? []) as Array<{
        conversation_id: string;
        last_read_at: string | null;
      }>;
      const ids = parts.map((p) => p.conversation_id);
      if (ids.length === 0) {
        if (!cancelled) setUnread(0);
        return;
      }
      const readMap = new Map<string, string | null>(
        parts.map((p) => [p.conversation_id, p.last_read_at]),
      );
      const { data: recentRaw } = await supabase
        .from("messages")
        .select("conversation_id, sender_id, created_at")
        .in("conversation_id", ids)
        .order("created_at", { ascending: false })
        .limit(200);
      const recent = (recentRaw ?? []) as Array<{
        conversation_id: string;
        sender_id: string;
        created_at: string;
      }>;
      let count = 0;
      recent.forEach((m) => {
        if (m.sender_id === userId) return;
        const lr = readMap.get(m.conversation_id);
        if (!lr || new Date(m.created_at) > new Date(lr)) count += 1;
      });
      if (!cancelled) setUnread(count);
    };
    refresh();
    const ch = supabase
      .channel(`header-unread-${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () =>
        refresh(),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "conversation_participants" },
        () => refresh(),
      )
      .subscribe();
    return () => {
      cancelled = true;
      supabase.removeChannel(ch);
    };
  }, [userId]);

  return unread;
}
