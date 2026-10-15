import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { CLINIC_ROLES, INVITE_ROLES, canInvite, type InviteRole } from "@/lib/invitation-rules";
import { sendNotification } from "@/lib/notify.server";

// É5 / 3.7 — Invitations by e-mail. A new address receives a Supabase
// invitation (link to /reset-password to choose a password); an existing
// account simply gets the role and a notification. Every invitation is kept
// in public.invitations.

async function hasRole(userId: string, role: string) {
  const { data } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: role as never });
  return !!data;
}

async function administers(clinicId: string | undefined, userId: string) {
  if (!clinicId) return false;
  const { data: clinic } = await supabaseAdmin
    .from("clinics")
    .select("owner_id")
    .eq("id", clinicId)
    .maybeSingle();
  if (clinic?.owner_id === userId) return true;
  const { data: m } = await supabaseAdmin
    .from("clinic_members")
    .select("role")
    .eq("clinic_id", clinicId)
    .eq("user_id", userId)
    .maybeSingle();
  return m?.role === "admin" || m?.role === "super_admin";
}

/** Page where the invited person chooses a password (Supabase site URL otherwise). */
function inviteRedirect(): string | undefined {
  const site = process.env.PUBLIC_SITE_URL?.replace(/\/$/, "");
  return site ? `${site}/reset-password` : undefined;
}

/** Gives the invited account its role (and clinic or doctor links). */
async function applyRole(role: InviteRole, userId: string, inviterId: string, clinicId?: string) {
  const addRole = (r: string) =>
    supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: userId, role: r as never }, { onConflict: "user_id,role" });
  const joinClinic = async (id: string) => {
    const { data: existing } = await supabaseAdmin
      .from("clinic_members")
      .select("id")
      .eq("clinic_id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing) return null;
    const { data } = await supabaseAdmin
      .from("clinic_members")
      .insert({ clinic_id: id, user_id: userId, role: "staff" })
      .select("id")
      .single();
    return data?.id ?? null;
  };

  switch (role) {
    case "clinic_admin":
    case "lab_technician":
      await addRole(role);
      if (clinicId) await joinClinic(clinicId);
      return;
    case "pharmacist":
      await addRole("pharmacist");
      // Like a self sign-up: documents are verified from /verification before any access.
      await supabaseAdmin
        .from("profiles")
        .update({ verification_status: "unverified" })
        .eq("id", userId)
        .neq("verification_status", "verified");
      return;
    case "nurse":
      await addRole("nurse");
      await joinClinic(clinicId!);
      return;
    case "clinic_staff":
      await joinClinic(clinicId!);
      return;
    case "assistant": {
      // Same effect as add_assistant_by_email: role, delegation, queue of the doctor's clinics.
      await addRole("assistant");
      const { data: owned } = await supabaseAdmin
        .from("clinics")
        .select("id")
        .eq("owner_id", inviterId);
      const added: string[] = [];
      for (const c of owned ?? []) {
        const id = await joinClinic(c.id);
        if (id) added.push(id);
      }
      await supabaseAdmin
        .from("doctor_assistants")
        .upsert(
          { doctor_id: inviterId, assistant_id: userId, added_clinic_member_ids: added },
          { onConflict: "doctor_id,assistant_id" },
        );
      return;
    }
  }
}

export const inviteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        email: z.string().trim().email().max(255),
        fullName: z.string().trim().max(120).optional(),
        role: z.enum(INVITE_ROLES),
        clinicId: z.string().uuid().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const me = context.userId;
    if (CLINIC_ROLES.includes(data.role) && !data.clinicId) throw new Error("clinic_required");
    const allowed = canInvite(
      {
        isPlatformAdmin: await hasRole(me, "platform_admin"),
        isDoctor: await hasRole(me, "doctor"),
        administersClinic: await administers(data.clinicId, me),
      },
      data.role,
    );
    if (!allowed) throw new Error("forbidden");

    const { data: existingId } = await supabaseAdmin.rpc("user_id_by_email", {
      _email: data.email,
    });
    let userId = existingId as string | null;
    if (userId === me) throw new Error("self");
    let status: "sent" | "existing_account" = "existing_account";

    if (!userId) {
      const { data: invited, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(
        data.email,
        {
          redirectTo: inviteRedirect(),
          data: { full_name: data.fullName ?? "", invited_role: data.role },
        },
      );
      if (error || !invited.user) throw new Error(error?.message ?? "invite_failed");
      userId = invited.user.id;
      status = "sent";
      if (data.fullName) {
        await supabaseAdmin.from("profiles").update({ full_name: data.fullName }).eq("id", userId);
      }
    } else {
      await sendNotification({
        userId,
        kind: "invitation",
        titleKey: "notif_invitation_title",
        bodyKey: "notif_invitation_body",
        link: "/",
      });
    }

    await applyRole(data.role, userId, me, data.clinicId);
    await supabaseAdmin.from("invitations").insert({
      email: data.email.toLowerCase(),
      role: data.role,
      clinic_id: data.clinicId ?? null,
      invited_by: me,
      user_id: userId,
      status,
    });
    return { status };
  });
