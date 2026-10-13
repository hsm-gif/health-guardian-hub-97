import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  buildUpdateManifest,
  DESKTOP_CHANNELS,
  DESKTOP_PLATFORMS,
  MANIFEST_FILE,
  offeredStatuses,
  pickLatestRelease,
  type DesktopChannel,
  type DesktopPlatform,
  type DesktopRelease,
} from "@/lib/desktop-updates";

// electron-updater feed: GET /api/public/desktop/update/{channel}/{platform}/latest.yml
export const Route = createFileRoute("/api/public/desktop/update/$channel/$platform/$file")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const channel = params.channel as DesktopChannel;
        const platform = params.platform as DesktopPlatform;
        if (!DESKTOP_CHANNELS.includes(channel) || !DESKTOP_PLATFORMS.includes(platform)) {
          return new Response("Unknown channel or platform", { status: 404 });
        }
        if (params.file !== MANIFEST_FILE[platform])
          return new Response("Not found", { status: 404 });

        const { data, error } = await supabaseAdmin
          .from("desktop_releases")
          .select("*")
          .eq("platform", platform)
          .in("status", offeredStatuses(channel));
        if (error) return new Response("Update server unavailable", { status: 503 });

        const release = pickLatestRelease(
          (data ?? []) as unknown as DesktopRelease[],
          channel,
          platform,
        );
        if (!release) return new Response("No release", { status: 404 });

        const origin = (process.env.PUBLIC_SITE_URL ?? new URL(request.url).origin).replace(
          /\/$/,
          "",
        );
        const downloadUrl = `${origin}/api/public/desktop/download/${release.id}/${encodeURIComponent(release.file_name)}`;
        return new Response(JSON.stringify(buildUpdateManifest(release, downloadUrl), null, 2), {
          headers: {
            "content-type": "text/yaml; charset=utf-8",
            // Short cache so a suspension takes effect within a minute.
            "cache-control": "public, max-age=60",
          },
        });
      },
    },
  },
});
