import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const registerDicomInstance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      patientId: z.string().uuid(),
      studyUid: z.string().min(3).max(255),
      studyDate: z.string().optional(),
      modality: z.string().max(16).optional(),
      description: z.string().max(255).optional(),
      seriesUid: z.string().min(3).max(255),
      sopInstanceUid: z.string().min(3).max(255),
      storagePath: z.string().min(3).max(500),
      frameCount: z.number().int().min(1).default(1),
      sizeBytes: z.number().int().min(0).optional(),
    }).parse,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: existing } = await supabase
      .from("dicom_studies")
      .select("id")
      .eq("study_uid", data.studyUid)
      .maybeSingle();

    let studyId = existing?.id;
    if (!studyId) {
      const { data: study, error } = await supabase
        .from("dicom_studies")
        .insert({
          patient_id: data.patientId,
          doctor_id: userId,
          study_uid: data.studyUid,
          study_date: data.studyDate,
          modality: data.modality,
          description: data.description,
        })
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      studyId = study.id;
    }

    const { error: insErr } = await supabase.from("dicom_instances").insert({
      study_id: studyId,
      series_uid: data.seriesUid,
      sop_instance_uid: data.sopInstanceUid,
      storage_path: data.storagePath,
      frame_count: data.frameCount,
      size_bytes: data.sizeBytes,
    });
    if (insErr && !insErr.message.includes("duplicate")) throw new Error(insErr.message);

    const { count } = await supabase
      .from("dicom_instances")
      .select("id", { count: "exact", head: true })
      .eq("study_id", studyId);
    await supabase
      .from("dicom_studies")
      .update({ instances_count: count ?? 0 })
      .eq("id", studyId);

    return { studyId };
  });

export const listPatientDicomStudies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ patientId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("dicom_studies")
      .select("*")
      .eq("patient_id", data.patientId)
      .order("study_date", { ascending: false, nullsFirst: false });
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });

export const listStudyInstances = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ studyId: z.string().uuid() }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("dicom_instances")
      .select("*")
      .eq("study_id", data.studyId)
      .order("series_uid")
      .order("sop_instance_uid");
    if (error) throw new Error(error.message);
    return { items: rows ?? [] };
  });

export const getDicomSignedUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ storagePath: z.string().min(3).max(500) }).parse)
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: signed, error } = await supabase.storage
      .from("dicom-files")
      .createSignedUrl(data.storagePath, 3600);
    if (error) throw new Error(error.message);
    return { url: signed.signedUrl };
  });
