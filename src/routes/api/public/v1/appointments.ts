import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authenticateApiKey } from "@/lib/api-keys-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const createSchema = z.object({
  doctor_id: z.string().uuid(),
  patient_name: z.string().min(1).max(255),
  patient_phone: z.string().min(4).max(40),
  patient_email: z.string().email().optional(),
  requested_at: z.string().datetime(),
  reason: z.string().max(2000).optional(),
  service_type: z.enum(["clinic_visit", "home_visit", "teleconsultation"]).optional(),
});

export const Route = createFileRoute("/api/public/v1/appointments")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateApiKey(
          request.headers.get("authorization"),
          "appointments:read",
        );
        if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
        const url = new URL(request.url);
        const limit = Math.min(100, Number(url.searchParams.get("limit") ?? 50));
        const { data, error } = await supabaseAdmin
          .from("appointments")
          .select("id, doctor_id, patient_name, requested_at, status, service_type, created_at")
          .eq("doctor_id", auth.ownerId)
          .order("requested_at", { ascending: false })
          .limit(limit);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        return Response.json({ data });
      },
      POST: async ({ request }) => {
        const auth = await authenticateApiKey(
          request.headers.get("authorization"),
          "appointments:write",
        );
        if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON" }, { status: 400 });
        }
        const parsed = createSchema.safeParse(body);
        if (!parsed.success)
          return Response.json({ error: parsed.error.format() }, { status: 422 });
        const { data, error } = await supabaseAdmin
          .from("appointments")
          .insert({ ...parsed.data, status: "pending" })
          .select("id, doctor_id, patient_name, requested_at, status")
          .single();
        if (error) return Response.json({ error: error.message }, { status: 500 });
        return Response.json({ data }, { status: 201 });
      },
    },
  },
});
