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
/**
 * Find or create the direct conversation with another user. Done in one server
 * step (start_direct_conversation): the conversation is created with both
 * participants, and a recipient refusing messages is respected.
 */
export async function openOrCreateDirectConversation(otherUserId: string) {
  const { data, error } = await supabase.rpc("start_direct_conversation", {
    _other_user_id: otherUserId,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

/**
 * Find or create a conversation addressed to a clinic. All clinic members (any role)
 * are added as participants alongside the sender (start_clinic_conversation).
 */
export async function openOrCreateClinicConversation(clinicId: string) {
  const { data, error } = await supabase.rpc("start_clinic_conversation", { _clinic_id: clinicId });
  if (error) throw new Error(error.message);
  return data as string;
}

export type Attachment = {
  /** Signed URL (short-lived). May be empty/expired; resolve via getSignedAttachmentUrl. */
  url: string;
  /** Storage object path inside the chat-attachments bucket. Source of truth. */
  path?: string;
  name: string;
  mime: string;
  size: number;
  kind: "image" | "audio" | "video" | "file";
};

const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour

/** Extract a storage path from a legacy public URL of the chat-attachments bucket. */
function extractChatAttachmentPath(url: string): string | null {
  if (!url) return null;
  const m = url.match(/\/storage\/v1\/object\/(?:public|sign)\/chat-attachments\/([^?]+)/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Return a fresh signed URL for a chat attachment. Caches signed URLs in
 * memory for most of their TTL. Works with both new attachments (which carry
 * `path`) and legacy ones (where `path` is derived from the public URL).
 */
export async function getSignedAttachmentUrl(att: Attachment): Promise<string> {
  const path = att.path ?? extractChatAttachmentPath(att.url);
  if (!path) return att.url;
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.url;
  const { data, error } = await supabase.storage
    .from("chat-attachments")
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    // Fall back to stored URL so the UI at least renders an error state
    return att.url;
  }
  signedUrlCache.set(path, {
    url: data.signedUrl,
    expiresAt: Date.now() + (SIGNED_URL_TTL_SECONDS - 60) * 1000,
  });
  return data.signedUrl;
}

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
  const { data: signed } = await supabase.storage
    .from("chat-attachments")
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  const mime = file.type || "application/octet-stream";
  const kind: Attachment["kind"] = mime.startsWith("image/")
    ? "image"
    : mime.startsWith("audio/")
      ? "audio"
      : mime.startsWith("video/")
        ? "video"
        : "file";
  return {
    url: signed?.signedUrl ?? "",
    path,
    name: file.name,
    mime,
    size: file.size,
    kind,
  };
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
  const { error } = await supabase.from("messages").insert({
    conversation_id: conversationId,
    sender_id: userId,
    body: trimmed || (attachments[0]?.name ?? ""),
    attachments: attachments as unknown as never,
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
