import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyAnalyzerKey } from "@/lib/lab-analyzer-auth.server";
import { clientIp } from "@/lib/lab/net";
import { parseHl7, hl7OruSampleCode, hl7OruToLabResults } from "@/lib/fhir-mapping";

export const Route = createFileRoute("/api/public/lab/hl7/results")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = clientIp(request.headers.get("x-forwarded-for"));
        const analyzer = await verifyAnalyzerKey(request.headers.get("authorization"), ip);
        if (!analyzer || analyzer.protocol !== "hl7") {
          return new Response("Unauthorized", { status: 401 });
        }

        const raw = await request.text();
        if (!raw || raw.length > 500_000) {
          return new Response("Invalid payload", { status: 400 });
        }

        let parsed;
        let error: string | null = null;
        let matchedSampleId: string | null = null;
        let inserted = 0;

        try {
          const msg = parseHl7(raw);
          if (!msg.messageType.startsWith("ORU")) {
            throw new Error("Only ORU^R01 supported");
          }
          parsed = msg;

          const sampleCode = hl7OruSampleCode(msg);
          if (!sampleCode) throw new Error("Missing OBR-3 sample code");

          const { data: sample } = await supabaseAdmin
            .from("lab_samples")
            .select("id,clinic_id")
            .eq("sample_code", sampleCode)
            // Only the samples of the analyzer's own lab.
            .eq("clinic_id", analyzer.clinic_id)
            .maybeSingle();
          if (!sample) throw new Error(`Sample ${sampleCode} not found`);
          matchedSampleId = sample.id;

          // Refuse if sample already signed
          const { data: sig } = await supabaseAdmin
            .from("lab_signatures")
            .select("id")
            .eq("sample_id", sample.id)
            .is("revoked_at", null)
            .maybeSingle();
          if (sig) throw new Error("Sample already signed (locked)");

          const rows = hl7OruToLabResults(msg);
          if (rows.length > 0) {
            const { error: insErr } = await supabaseAdmin.from("lab_results").insert(
              rows.map((r) => ({
                sample_id: sample.id,
                analyzer_id: analyzer.id,
                ...r,
                status: "preliminary",
              })),
            );
            if (insErr) throw new Error(insErr.message);
            inserted = rows.length;
          }

          await supabaseAdmin
            .from("lab_samples")
            .update({ status: "analyzed" })
            .eq("id", sample.id);
        } catch (e) {
          error = e instanceof Error ? e.message : "Unknown error";
        }

        await supabaseAdmin.from("lab_analyzer_messages").insert({
          analyzer_id: analyzer.id,
          protocol: "hl7",
          raw_payload: raw.slice(0, 500_000),
          parsed: parsed ? JSON.parse(JSON.stringify(parsed)) : null,
          matched_sample_id: matchedSampleId,
          status: error ? "error" : "processed",
          error,
          ip,
        });

        if (error) {
          return new Response(JSON.stringify({ ok: false, error }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        return Response.json({ ok: true, inserted, sampleId: matchedSampleId });
      },
    },
  },
});
