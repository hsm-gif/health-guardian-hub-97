import { supabase } from "@/integrations/supabase/client";

export type ConversationRow = {
  id: string;
  kind: "direct" | "clinic";
  clinic_id: string | null;
  created_by: string;
  created_at: string;
  last_message_at: string;
};

export type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  attachments: unknown;
  created_at: string;
};

/**
 * Find an existing 1-1 conversation between the current user and `otherUserId`,
 * or create a new one. Returns the conversation id.
 */
export async function openOrCreateDirectConversation(otherUserId: string) {
  const { data: me } = await supabase.auth.getUser();
  const userId = me.user?.id;
  if (!userId) throw new Error("not_authenticated");
  if (userId === otherUserId) throw new Error("cannot_message_self");

  // Look for existing direct conversation with exactly these 2 participants.
  const { data: mine } = await supabase
    .from("conversation_participants")
    .select("conversation_id, conversations!inner(id, kind)")
    .eq("user_id", userId);

  const candidateIds = ((mine ?? []) as unknown as Array<{
    conversation_id: string;
    conversations: { id: string; kind: string };
  }>)
    .filter((r) => r.conversations?.kind === "direct")
    .map((r) => r.conversation_id);

  if (candidateIds.length > 0) {
    const { data: matches } = await supabase
      .from("conversation_participants")
      .select("conversation_id, user_id")
      .in("conversation_id", candidateIds)
      .eq("user_id", otherUserId);
    if (matches && matches.length > 0) return matches[0].conversation_id;
  }

  // Check recipient accepts messages
  const { data: rec } = await supabase
    .from("profiles")
    .select("accept_messages")
    .eq("id", otherUserId)
    .maybeSingle();
  if (rec && rec.accept_messages === false) {
    throw new Error("recipient_blocks_messages");
  }

  const { data: conv, error } = await supabase
    .from("conversations")
    .insert({ kind: "direct", created_by: userId })
    .select("id")
    .single();
  if (error || !conv) throw error ?? new Error("create_failed");

  const { error: pErr } = await supabase.from("conversation_participants").insert([
    { conversation_id: conv.id, user_id: userId },
    { conversation_id: conv.id, user_id: otherUserId },
  ]);
  if (pErr) throw pErr;
  return conv.id;
}

/**
 * Find or create a conversation addressed to a clinic. All clinic members (any role)
 * are added as participants alongside the sender.
 */
export async function openOrCreateClinicConversation(clinicId: string) {
  const { data: me } = await supabase.auth.getUser();
  const userId = me.user?.id;
  if (!userId) throw new Error("not_authenticated");

  // Existing convo started by me for this clinic
  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("kind", "clinic")
    .eq("clinic_id", clinicId)
    .eq("created_by", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (existing) return existing.id;

  // Resolve clinic owner + members
  const [{ data: clinic }, { data: members }] = await Promise.all([
    supabase.from("clinics").select("owner_id").eq("id", clinicId).maybeSingle(),
    supabase.from("clinic_members").select("user_id").eq("clinic_id", clinicId),
  ]);
  const memberIds = new Set<string>();
  if (clinic?.owner_id) memberIds.add(clinic.owner_id);
  (members ?? []).forEach((m) => memberIds.add(m.user_id));
  memberIds.add(userId);

  const { data: conv, error } = await supabase
    .from("conversations")
    .insert({ kind: "clinic", clinic_id: clinicId, created_by: userId })
    .select("id")
    .single();
  if (error || !conv) throw error ?? new Error("create_failed");

  const rows = Array.from(memberIds).map((uid) => ({
    conversation_id: conv.id,
    user_id: uid,
  }));
  const { error: pErr } = await supabase.from("conversation_participants").insert(rows);
  if (pErr) throw pErr;
  return conv.id;
}

export type Attachment = {
  url: string;
  name: string;
  mime: string;
  size: number;
  kind: "image" | "audio" | "video" | "file";
};

export async function uploadChatAttachment(
  conversationId: string,
  file: File,
): Promise<Attachment> {
  const { data: me } = await supabase.auth.getUser();
  const userId = me.user?.id;
  if (!userId) throw new Error("not_authenticated");
  const ext = (file.name.split(".").pop() || "bin").toLowerCase();
  const path = `${userId}/${conversationId}/${Date.now()}-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("chat-attachments")
    .upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  if (error) throw error;
  const { data: pub } = supabase.storage.from("chat-attachments").getPublicUrl(path);
  const mime = file.type || "application/octet-stream";
  const kind: Attachment["kind"] = mime.startsWith("image/")
    ? "image"
    : mime.startsWith("audio/")
      ? "audio"
      : mime.startsWith("video/")
        ? "video"
        : "file";
  return { url: pub.publicUrl, name: file.name, mime, size: file.size, kind };
}

export async function sendMessage(
  conversationId: string,
  body: string,
  attachments: Attachment[] = [],
) {
  const { data: me } = await supabase.auth.getUser();
  const userId = me.user?.id;
  if (!userId) throw new Error("not_authenticated");
  const trimmed = body.trim();
  if (!trimmed && attachments.length === 0) return;
  const { error } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversationId,
      sender_id: userId,
      body: trimmed || (attachments[0]?.name ?? ""),
      attachments: attachments as unknown as object[],
    });
  if (error) throw error;
}

export async function markConversationRead(conversationId: string) {
  const { data: me } = await supabase.auth.getUser();
  const userId = me.user?.id;
  if (!userId) return;
  await supabase
    .from("conversation_participants")
    .update({ last_read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("user_id", userId);
}
