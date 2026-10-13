import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Installer download for the desktop updater: redirects to a short-lived signed
// URL. `{file}.blockmap` serves the block map used for differential updates.
// Suspended and draft builds are never served.
export const Route = createFileRoute("/api/public/desktop/download/$releaseId/$file")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (!UUID_RE.test(params.releaseId)) return new Response("Not found", { status: 404 });

        const { data: release } = await supabaseAdmin
          .from("desktop_releases")
          .select("file_name, storage_path, blockmap_path, status")
          .eq("id", params.releaseId)
          .maybeSingle();
        if (!release || !["beta", "stable"].includes(release.status)) {
          return new Response("Not found", { status: 404 });
        }

        let path: string | null = null;
        if (params.file === release.file_name) path = release.storage_path;
        else if (params.file === `${release.file_name}.blockmap`) path = release.blockmap_path;
        if (!path) return new Response("Not found", { status: 404 });

        const { data: signed, error } = await supabaseAdmin.storage
          .from("desktop-releases")
          .createSignedUrl(path, 15 * 60);
        if (error || !signed) return new Response("Download unavailable", { status: 503 });
        return new Response(null, {
          status: 302,
          headers: { location: signed.signedUrl, "cache-control": "no-store" },
        });
      },
    },
  },
});
