import { createFileRoute } from "@tanstack/react-router";
import { authenticateApiKey } from "@/lib/api-keys-auth.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const Route = createFileRoute("/api/public/v1/orders")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const auth = await authenticateApiKey(request.headers.get("authorization"), "orders:read");
        if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
        const url = new URL(request.url);
        const limit = Math.min(100, Number(url.searchParams.get("limit") ?? 50));
        const { data, error } = await supabaseAdmin
          .from("storefront_orders")
          .select("id, status, total, currency, created_at")
          .eq("owner_user_id", auth.ownerId)
          .order("created_at", { ascending: false })
          .limit(limit);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        return Response.json({ data });
      },
    },
  },
});
