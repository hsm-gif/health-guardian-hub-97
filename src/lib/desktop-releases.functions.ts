import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { canTransition, isValidVersion, type DesktopReleaseStatus } from "@/lib/desktop-updates";

// Admin side of the MediLink Desktop update server (docs/PLAN-V2.md, lot D1).

async function assertAdmin(userId: string) {
  const { data } = await supabaseAdmin
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "platform_admin")
    .maybeSingle();
  if (!data) throw new Error("Forbidden");
}

const Version = z.string().refine(isValidVersion, "Version attendue : 1.2.3");
const Platform = z.enum(["win", "mac", "linux"]);
const Status = z.enum(["draft", "beta", "stable", "suspended"]);
const FileName = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[\w.\- ]+$/, "Nom de fichier invalide");

export const adminListDesktopReleases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const [{ data: releases }, { data: devices }] = await Promise.all([
      supabaseAdmin.from("desktop_releases").select("*").order("created_at", { ascending: false }),
      supabaseAdmin
        .from("user_devices")
        .select("app_version, platform")
        .is("revoked_at", null)
        .limit(50000),
    ]);
    // Active computers per installed version, to follow a rollout.
    const byVersion: Record<string, number> = {};
    for (const d of devices ?? []) {
      const v = d.app_version ?? "?";
      byVersion[v] = (byVersion[v] ?? 0) + 1;
    }
    return { releases: releases ?? [], devicesByVersion: byVersion };
  });

/** Signed upload URLs for the installer (and its optional block map). */
export const adminCreateDesktopUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        version: Version,
        platform: Platform,
        fileName: FileName,
        withBlockmap: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const base = `${data.platform}/${data.version}/${data.fileName}`;
    const bucket = supabaseAdmin.storage.from("desktop-releases");
    const installer = await bucket.createSignedUploadUrl(base, { upsert: true });
    if (installer.error) throw new Error(installer.error.message);
    let blockmap: { path: string; token: string } | null = null;
    if (data.withBlockmap) {
      const b = await bucket.createSignedUploadUrl(`${base}.blockmap`, { upsert: true });
      if (b.error) throw new Error(b.error.message);
      blockmap = { path: b.data.path, token: b.data.token };
    }
    return { installer: { path: installer.data.path, token: installer.data.token }, blockmap };
  });

export const adminCreateDesktopRelease = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        version: Version,
        platform: Platform,
        fileName: FileName,
        storagePath: z.string().min(1),
        blockmapPath: z.string().min(1).nullable(),
        sha512: z.string().regex(/^[A-Za-z0-9+/]{86}==$/, "SHA-512 en base64 attendu"),
        size: z.number().int().positive(),
        notesFr: z.string().max(5000).nullable(),
        notesAr: z.string().max(5000).nullable(),
        rolloutPercent: z.number().int().min(1).max(100),
        minVersion: Version.nullable(),
        status: z.enum(["draft", "beta"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const prefix = `${data.platform}/${data.version}/`;
    if (
      !data.storagePath.startsWith(prefix) ||
      (data.blockmapPath && !data.blockmapPath.startsWith(prefix))
    ) {
      throw new Error("Chemin de fichier inattendu");
    }
    const { data: row, error } = await supabaseAdmin
      .from("desktop_releases")
      .insert({
        version: data.version,
        platform: data.platform,
        status: data.status,
        file_name: data.fileName,
        storage_path: data.storagePath,
        blockmap_path: data.blockmapPath,
        sha512: data.sha512,
        size: data.size,
        release_notes_fr: data.notesFr,
        release_notes_ar: data.notesAr,
        rollout_percent: data.rolloutPercent,
        min_version: data.minVersion,
        created_by: context.userId,
        published_at: data.status === "draft" ? null : new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error)
      throw new Error(
        error.code === "23505" ? "Cette version existe déjà pour cette plateforme" : error.message,
      );
    return row;
  });

export const adminUpdateDesktopRelease = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        status: Status.optional(),
        rolloutPercent: z.number().int().min(1).max(100).optional(),
        notesFr: z.string().max(5000).nullable().optional(),
        notesAr: z.string().max(5000).nullable().optional(),
        minVersion: Version.nullable().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.userId);
    const { data: current } = await supabaseAdmin
      .from("desktop_releases")
      .select("status, published_at")
      .eq("id", data.id)
      .maybeSingle();
    if (!current) throw new Error("Version introuvable");

    const patch: TablesUpdate<"desktop_releases"> = {};
    if (data.status && data.status !== current.status) {
      if (!canTransition(current.status as DesktopReleaseStatus, data.status)) {
        throw new Error(`Passage ${current.status} → ${data.status} non autorisé`);
      }
      patch.status = data.status;
      if (!current.published_at && data.status !== "suspended")
        patch.published_at = new Date().toISOString();
    }
    if (data.rolloutPercent !== undefined) patch.rollout_percent = data.rolloutPercent;
    if (data.notesFr !== undefined) patch.release_notes_fr = data.notesFr;
    if (data.notesAr !== undefined) patch.release_notes_ar = data.notesAr;
    if (data.minVersion !== undefined) patch.min_version = data.minVersion;
    if (!Object.keys(patch).length) return { ok: true };

    // Guarded on the status we checked, so two admins cannot race a transition.
    const { error } = await supabaseAdmin
      .from("desktop_releases")
      .update(patch)
      .eq("id", data.id)
      .eq("status", current.status);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
