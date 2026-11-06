import { createFileRoute } from "@tanstack/react-router";
import { authenticateApiKey } from "@/lib/api-keys-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const Route = createFileRoute("/api/public/v1/patients")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateApiKey(
          request.headers.get("authorization"),
          "patients:read",
        );
        if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
        const url = new URL(request.url);
        const limit = Math.min(100, Number(url.searchParams.get("limit") ?? 50));
        const { data, error } = await supabaseAdmin
          .from("patients")
          .select("id, full_name, phone, created_at")
          .eq("user_id", auth.ownerId)
          .order("created_at", { ascending: false })
          .limit(limit);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        return Response.json({ data });
      },
    },
  },
});
