import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

function fmt(d: Date) {
  return d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}
function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

export const Route = createFileRoute("/api/public/teleconsultations/$id/ics")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const url = new URL(request.url);
        const token = url.searchParams.get("token") ?? "";

        const { data: tc } = await supabaseAdmin
          .from("teleconsultations")
          .select("id,title,scheduled_at,duration_minutes,share_token,patient_name,room_name")
          .eq("id", params.id)
          .maybeSingle();

        if (!tc || !tc.scheduled_at) {
          return new Response("Not found", { status: 404 });
        }
        if (!tc.share_token || tc.share_token !== token) {
          return new Response("Unauthorized", { status: 401 });
        }

        const start = new Date(tc.scheduled_at);
        const end = new Date(start.getTime() + (tc.duration_minutes ?? 30) * 60_000);
        const joinUrl = `${url.origin}/j/${tc.share_token}`;
        const title = tc.title || "Téléconsultation";
        const desc = `Téléconsultation${tc.patient_name ? " avec " + tc.patient_name : ""}.\nLien: ${joinUrl}`;

        const ics = [
          "BEGIN:VCALENDAR",
          "VERSION:2.0",
          "PRODID:-//MediLink//Teleconsultation//FR",
          "CALSCALE:GREGORIAN",
          "METHOD:PUBLISH",
          "BEGIN:VEVENT",
          `UID:tc-${tc.id}@medilink`,
          `DTSTAMP:${fmt(new Date())}`,
          `DTSTART:${fmt(start)}`,
          `DTEND:${fmt(end)}`,
          `SUMMARY:${esc(title)}`,
          `DESCRIPTION:${esc(desc)}`,
          `URL:${joinUrl}`,
          `LOCATION:${esc(joinUrl)}`,
          "BEGIN:VALARM",
          "ACTION:DISPLAY",
          "DESCRIPTION:Rappel téléconsultation",
          "TRIGGER:-PT15M",
          "END:VALARM",
          "END:VEVENT",
          "END:VCALENDAR",
        ].join("\r\n");

        return new Response(ics, {
          status: 200,
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": `attachment; filename="teleconsultation-${tc.id}.ics"`,
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
