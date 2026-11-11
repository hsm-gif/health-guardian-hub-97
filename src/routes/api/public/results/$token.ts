import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ipRateLimitResponse } from "@/lib/rate-limit.server";

export const Route = createFileRoute("/api/public/results/$token")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const token = params.token;
        if (!token || token.length > 64) return new Response("Bad token", { status: 400 });
        const limited = await ipRateLimitResponse("results-token", 600, 60);
        if (limited) return limited;
        const { data: access } = await supabaseAdmin
          .from("lab_result_access")
          .select("sample_id,expires_at,revoked_at")
          .eq("access_token", token)
          .maybeSingle();
        if (!access || access.revoked_at) return new Response("Not found", { status: 404 });
        if (new Date(access.expires_at) < new Date())
          return new Response("Expired", { status: 410 });

        const { data: sample } = await supabaseAdmin
          .from("lab_samples")
          .select("patient_name,collected_at,test_type,status")
          .eq("id", access.sample_id)
          .maybeSingle();
        if (!sample) return new Response("Not found", { status: 404 });

        const parts = (sample.patient_name || "").trim().split(/\s+/);
        const initials = (parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "");

        return Response.json({
          initials: initials.toUpperCase() || "??",
          collectedAt: sample.collected_at,
          status: sample.status,
        });
      },
    },
  },
});
