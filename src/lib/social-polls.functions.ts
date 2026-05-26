import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const PROVIDER_ROLES = ["doctor", "clinic_admin", "supplier", "lab_technician", "platform_admin"];

const createPollPostSchema = z.object({
  content: z.string().trim().min(1).max(1000),
  audience: z.enum(["public", "doctors_only", "care_team"]).default("public"),
  question: z.string().trim().min(1).max(200),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(4),
  duration_hours: z.number().int().min(1).max(168), // 1h to 7d
  allow_multiple: z.boolean().default(false),
});

export const createPostWithPoll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => createPollPostSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Restrict to providers/doctors
    const { data: rolesData } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);
    const userRoles = (rolesData ?? []).map((r: { role: string }) => r.role);
    const isProvider = userRoles.some((r) => PROVIDER_ROLES.includes(r));
    if (!isProvider) {
      throw new Error("Seuls les médecins et prestataires peuvent créer des sondages.");
    }

    // 1) Create post
    const { data: post, error: postErr } = await supabase
      .from("social_posts")
      .insert({
        author_id: userId,
        content: data.content,
        audience: data.audience,
        is_anonymous: false,
        sick_severity: 0,
      })
      .select("id")
      .single();
    if (postErr || !post) throw new Error(postErr?.message ?? "Échec création post");

    const closesAt = new Date(Date.now() + data.duration_hours * 3600 * 1000).toISOString();

    // 2) Create poll
    const { error: pollErr } = await supabase.from("social_post_polls").insert({
      post_id: post.id,
      question: data.question,
      closes_at: closesAt,
      allow_multiple: data.allow_multiple,
    });
    if (pollErr) {
      await supabase.from("social_posts").delete().eq("id", post.id);
      throw new Error(pollErr.message);
    }

    // 3) Create options
    const optionRows = data.options.map((label, i) => ({
      post_id: post.id,
      label,
      option_position: i,
    }));
    const { error: optErr } = await supabase
      .from("social_post_poll_options")
      .insert(optionRows);
    if (optErr) {
      await supabase.from("social_posts").delete().eq("id", post.id);
      throw new Error(optErr.message);
    }

    return { id: post.id };
  });

export const votePoll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      post_id: z.string().uuid(),
      option_ids: z.array(z.string().uuid()).min(1).max(4),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: poll, error: pErr } = await supabase
      .from("social_post_polls")
      .select("post_id, closes_at, allow_multiple")
      .eq("post_id", data.post_id)
      .single();
    if (pErr || !poll) throw new Error("Sondage introuvable");
    if (new Date(poll.closes_at).getTime() <= Date.now()) {
      throw new Error("Ce sondage est terminé.");
    }
    if (!poll.allow_multiple && data.option_ids.length > 1) {
      throw new Error("Ce sondage n'autorise qu'un seul choix.");
    }

    // Clear previous votes for this user on this poll (allow vote change while open)
    await supabase
      .from("social_post_poll_votes")
      .delete()
      .eq("post_id", data.post_id)
      .eq("user_id", userId);

    const rows = data.option_ids.map((option_id) => ({
      post_id: data.post_id,
      option_id,
      user_id: userId,
    }));
    const { error: vErr } = await supabase.from("social_post_poll_votes").insert(rows);
    if (vErr) throw new Error(vErr.message);

    return { ok: true };
  });

export const getPollResults = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ post_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const [{ data: poll }, { data: results, error: rErr }, { data: myVotes }] =
      await Promise.all([
        supabase
          .from("social_post_polls")
          .select("post_id, question, closes_at, allow_multiple")
          .eq("post_id", data.post_id)
          .maybeSingle(),
        supabase.rpc("get_poll_results", { _post_id: data.post_id }),
        supabase
          .from("social_post_poll_votes")
          .select("option_id")
          .eq("post_id", data.post_id)
          .eq("user_id", userId),
      ]);

    if (!poll) return null;
    if (rErr) throw new Error(rErr.message);

    return {
      poll,
      results: (results ?? []) as Array<{
        option_id: string;
        label: string;
        option_position: number;
        votes: number;
      }>,
      my_vote: (myVotes ?? []).map((v: { option_id: string }) => v.option_id),
    };
  });
