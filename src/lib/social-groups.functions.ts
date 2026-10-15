import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sendNotification } from "@/lib/notify.server";

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "group"
  );
}

const createSchema = z.object({
  name: z.string().trim().min(3).max(80),
  description: z.string().trim().max(500).optional().nullable(),
  privacy: z.enum(["public", "private", "secret"]),
  avatar_url: z.string().url().optional().nullable(),
  cover_url: z.string().url().optional().nullable(),
});

export const createGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => createSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const base = slugify(data.name);
    let slug = base;
    for (let i = 0; i < 6; i++) {
      const { data: existing } = await supabase
        .from("social_groups")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!existing) break;
      slug = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    }
    const { data: group, error } = await supabase
      .from("social_groups")
      .insert({
        name: data.name,
        slug,
        description: data.description ?? null,
        privacy: data.privacy,
        avatar_url: data.avatar_url ?? null,
        cover_url: data.cover_url ?? null,
        created_by: userId,
      })
      .select("id, slug")
      .single();
    if (error) throw new Error(error.message);
    return group;
  });

export const joinGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ group_id: z.string().uuid(), message: z.string().max(300).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: g, error: gErr } = await supabase
      .from("social_groups")
      .select("id, privacy")
      .eq("id", data.group_id)
      .single();
    if (gErr || !g) throw new Error("Groupe introuvable");

    const { data: banned } = await supabase
      .from("social_group_members")
      .select("status")
      .eq("group_id", g.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (banned?.status === "banned") throw new Error("Vous êtes banni de ce groupe");

    if (g.privacy === "public") {
      const { error } = await supabase
        .from("social_group_members")
        .insert({ group_id: g.id, user_id: userId, role: "member", status: "active" });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);
      return { joined: true };
    } else {
      const { error } = await supabase
        .from("social_group_join_requests")
        .insert({ group_id: g.id, user_id: userId, message: data.message ?? null });
      if (error && !error.message.includes("duplicate")) throw new Error(error.message);

      // Notify all admins/moderators of the group
      const { data: groupInfo } = await supabase
        .from("social_groups")
        .select("name, slug")
        .eq("id", g.id)
        .single();
      const { data: mods } = await supabase
        .from("social_group_members")
        .select("user_id")
        .eq("group_id", g.id)
        .eq("status", "active")
        .in("role", ["admin", "moderator"]);
      if (mods && groupInfo) {
        for (const m of mods) {
          await sendNotification({
            userId: m.user_id,
            kind: "group_join_request",
            titleKey: "notif_group_join_request_title",
            bodyKey: "notif_group_join_request_body",
            params: { group: groupInfo.name },
            link: `/social/groups/${groupInfo.slug}?tab=requests`,
          });
        }
      }
      return { joined: false, requested: true };
    }
  });

export const leaveGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ group_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: me } = await supabase
      .from("social_group_members")
      .select("role")
      .eq("group_id", data.group_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (me?.role === "admin") {
      const { count } = await supabase
        .from("social_group_members")
        .select("user_id", { count: "exact", head: true })
        .eq("group_id", data.group_id)
        .eq("role", "admin")
        .eq("status", "active");
      if ((count ?? 0) <= 1) {
        throw new Error(
          "Impossible de quitter : vous êtes le dernier administrateur. Promouvez d'abord un autre membre.",
        );
      }
    }
    const { error } = await supabase
      .from("social_group_members")
      .delete()
      .eq("group_id", data.group_id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setMemberRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        group_id: z.string().uuid(),
        user_id: z.string().uuid(),
        role: z.enum(["admin", "moderator", "member"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // Last-admin protection
    if (data.role !== "admin") {
      const { data: target } = await supabase
        .from("social_group_members")
        .select("role")
        .eq("group_id", data.group_id)
        .eq("user_id", data.user_id)
        .maybeSingle();
      if (target?.role === "admin") {
        const { count } = await supabase
          .from("social_group_members")
          .select("user_id", { count: "exact", head: true })
          .eq("group_id", data.group_id)
          .eq("role", "admin")
          .eq("status", "active");
        if ((count ?? 0) <= 1)
          throw new Error("Impossible de rétrograder le dernier administrateur.");
      }
    }
    const { error } = await supabase
      .from("social_group_members")
      .update({ role: data.role })
      .eq("group_id", data.group_id)
      .eq("user_id", data.user_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        group_id: z.string().uuid(),
        user_id: z.string().uuid(),
        ban: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: target } = await supabase
      .from("social_group_members")
      .select("role")
      .eq("group_id", data.group_id)
      .eq("user_id", data.user_id)
      .maybeSingle();
    if (target?.role === "admin") {
      const { count } = await supabase
        .from("social_group_members")
        .select("user_id", { count: "exact", head: true })
        .eq("group_id", data.group_id)
        .eq("role", "admin")
        .eq("status", "active");
      if ((count ?? 0) <= 1) throw new Error("Impossible de retirer le dernier administrateur.");
    }
    if (data.ban) {
      const { error } = await supabase
        .from("social_group_members")
        .update({ status: "banned", role: "member" })
        .eq("group_id", data.group_id)
        .eq("user_id", data.user_id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabase
        .from("social_group_members")
        .delete()
        .eq("group_id", data.group_id)
        .eq("user_id", data.user_id);
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const processJoinRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        request_id: z.string().uuid(),
        decision: z.enum(["approve", "reject"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: req, error: rErr } = await supabase
      .from("social_group_join_requests")
      .select("id, group_id, user_id")
      .eq("id", data.request_id)
      .single();
    if (rErr || !req) throw new Error("Demande introuvable");
    if (data.decision === "approve") {
      const { error } = await supabase
        .from("social_group_members")
        .upsert(
          { group_id: req.group_id, user_id: req.user_id, role: "member", status: "active" },
          { onConflict: "group_id,user_id" },
        );
      if (error) throw new Error(error.message);
    }
    await supabase.from("social_group_join_requests").delete().eq("id", req.id);

    // Notify the requester of the decision
    const { data: groupInfo } = await supabase
      .from("social_groups")
      .select("name, slug")
      .eq("id", req.group_id)
      .single();
    if (groupInfo) {
      const approved = data.decision === "approve";
      await sendNotification({
        userId: req.user_id,
        kind: approved ? "group_join_approved" : "group_join_rejected",
        titleKey: approved ? "notif_group_join_approved_title" : "notif_group_join_rejected_title",
        bodyKey: approved ? "notif_group_join_approved_body" : "notif_group_join_rejected_body",
        params: { group: groupInfo.name },
        link: approved ? `/social/groups/${groupInfo.slug}` : `/social/groups`,
      });
    }
    return { ok: true };
  });

export const updateGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        group_id: z.string().uuid(),
        name: z.string().trim().min(3).max(80).optional(),
        description: z.string().trim().max(500).nullable().optional(),
        privacy: z.enum(["public", "private", "secret"]).optional(),
        avatar_url: z.string().url().nullable().optional(),
        cover_url: z.string().url().nullable().optional(),
        post_approval: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { group_id, ...patch } = data;
    const { error } = await supabase.from("social_groups").update(patch).eq("id", group_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const inviteToGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        group_id: z.string().uuid(),
        user_ids: z.array(z.string().uuid()).min(1).max(50),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    // Filter out users already members or with pending invite
    const { data: existingMembers } = await supabase
      .from("social_group_members")
      .select("user_id")
      .eq("group_id", data.group_id)
      .in("user_id", data.user_ids);
    const { data: existingInvites } = await supabase
      .from("social_group_invites")
      .select("invited_user_id")
      .eq("group_id", data.group_id)
      .eq("status", "pending")
      .in("invited_user_id", data.user_ids);
    const skip = new Set<string>([
      ...(existingMembers ?? []).map((m) => m.user_id),
      ...(existingInvites ?? []).map((i) => i.invited_user_id),
    ]);
    const toInvite = data.user_ids.filter((u) => !skip.has(u));
    if (toInvite.length === 0) return { invited: 0, skipped: data.user_ids.length };
    const rows = toInvite.map((u) => ({
      group_id: data.group_id,
      invited_by: userId,
      invited_user_id: u,
    }));
    const { error } = await supabase.from("social_group_invites").insert(rows);
    if (error) throw new Error(error.message);
    return { invited: toInvite.length, skipped: skip.size };
  });

export const respondToInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        invite_id: z.string().uuid(),
        decision: z.enum(["accept", "decline"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: inv, error: e1 } = await supabase
      .from("social_group_invites")
      .select("id, invited_user_id, status")
      .eq("id", data.invite_id)
      .single();
    if (e1 || !inv) throw new Error("Invitation introuvable");
    if (inv.invited_user_id !== userId) throw new Error("Non autorisé");
    if (inv.status !== "pending") throw new Error("Invitation déjà traitée");
    const { error } = await supabase
      .from("social_group_invites")
      .update({ status: data.decision === "accept" ? "accepted" : "declined" })
      .eq("id", inv.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const cancelInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ invite_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase.from("social_group_invites").delete().eq("id", data.invite_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const moderateGroupPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        post_id: z.string().uuid(),
        decision: z.enum(["approve", "reject"]),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: link, error: e1 } = await supabase
      .from("social_group_posts")
      .select("post_id, group_id, status")
      .eq("post_id", data.post_id)
      .single();
    if (e1 || !link) throw new Error("Publication introuvable");
    const { data: post } = await supabase
      .from("social_posts")
      .select("author_id")
      .eq("id", link.post_id)
      .single();
    const { data: g } = await supabase
      .from("social_groups")
      .select("name, slug")
      .eq("id", link.group_id)
      .single();
    const newStatus = data.decision === "approve" ? "approved" : "rejected";
    const { error } = await supabase
      .from("social_group_posts")
      .update({ status: newStatus })
      .eq("post_id", data.post_id);
    if (error) throw new Error(error.message);
    if (post && g) {
      const approved = data.decision === "approve";
      await sendNotification({
        userId: post.author_id,
        kind: approved ? "group_post_approved" : "group_post_rejected",
        titleKey: approved ? "notif_group_post_approved_title" : "notif_group_post_rejected_title",
        bodyKey: approved ? "notif_group_post_approved_body" : "notif_group_post_rejected_body",
        params: { group: g.name },
        link: `/social/groups/${g.slug}`,
      });
    }
    return { ok: true };
  });

export const deleteGroupPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ post_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // RLS on social_group_posts already restricts to author or mod
    const { error: e1 } = await supabase
      .from("social_group_posts")
      .delete()
      .eq("post_id", data.post_id);
    if (e1) throw new Error(e1.message);
    const { error: e2 } = await supabase.from("social_posts").delete().eq("id", data.post_id);
    if (e2) throw new Error(e2.message);
    return { ok: true };
  });

export const createGroupPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        group_id: z.string().uuid(),
        content: z.string().trim().min(1).max(1000),
        image_url: z.string().url().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: post, error } = await supabase
      .from("social_posts")
      .insert({
        author_id: userId,
        content: data.content,
        audience: "public",
        is_anonymous: false,
        sick_severity: 0,
        image_url: data.image_url ?? null,
      })
      .select("id")
      .single();
    if (error || !post) throw new Error(error?.message ?? "Échec création");
    const { error: linkErr } = await supabase
      .from("social_group_posts")
      .insert({ post_id: post.id, group_id: data.group_id });
    if (linkErr) {
      await supabase.from("social_posts").delete().eq("id", post.id);
      throw new Error(linkErr.message);
    }
    return { id: post.id };
  });
