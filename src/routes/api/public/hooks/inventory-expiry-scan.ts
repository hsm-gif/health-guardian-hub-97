import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { checkCronAuth } from "@/lib/cron-auth.server";

export const Route = createFileRoute("/api/public/hooks/inventory-expiry-scan")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = checkCronAuth(request);
        if (denied) return denied;
        const { error } = await supabaseAdmin.rpc("scan_inventory_expiry" as any);
        if (error) return new Response(error.message, { status: 500 });
        return Response.json({ ok: true, at: new Date().toISOString() });
      },
    },
  },
});
