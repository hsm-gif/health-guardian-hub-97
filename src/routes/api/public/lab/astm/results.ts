import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyAnalyzerKey } from "@/lib/lab-analyzer-auth.server";
import { clientIp } from "@/lib/lab/net";
import { parseAstm, astmToResults } from "@/lib/astm";

export const Route = createFileRoute("/api/public/lab/astm/results")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ip = clientIp(request.headers.get("x-forwarded-for"));
        const analyzer = await verifyAnalyzerKey(request.headers.get("authorization"), ip);
        if (!analyzer || analyzer.protocol !== "astm") {
          return new Response("Unauthorized", { status: 401 });
        }
        const raw = await request.text();
        if (!raw || raw.length > 500_000) return new Response("Invalid payload", { status: 400 });

        let error: string | null = null;
        let matchedSampleId: string | null = null;
        let inserted = 0;

        try {
          const records = parseAstm(raw);
          const results = astmToResults(records);
          if (results.length === 0) throw new Error("No R records parsed");

          // All results in one batch share the same sample_code
          const sampleCode = results[0].sample_code;
          if (!results.every((r) => r.sample_code === sampleCode))
            throw new Error("Multi-sample batches not supported");

          const { data: sample } = await supabaseAdmin
            .from("lab_samples")
            .select("id,clinic_id")
            .eq("sample_code", sampleCode)
            // Only the samples of the analyzer's own lab.
            .eq("clinic_id", analyzer.clinic_id)
            .maybeSingle();
          if (!sample) throw new Error(`Sample ${sampleCode} not found`);
          matchedSampleId = sample.id;

          const { data: sig } = await supabaseAdmin
            .from("lab_signatures")
            .select("id")
            .eq("sample_id", sample.id)
            .is("revoked_at", null)
            .maybeSingle();
          if (sig) throw new Error("Sample already signed (locked)");

          const { error: insErr } = await supabaseAdmin.from("lab_results").insert(
            results.map((r) => ({
              sample_id: sample.id,
              analyzer_id: analyzer.id,
              loinc_code: r.loinc_code,
              analyte: r.analyte,
              value: r.value,
              unit: r.unit,
              ref_low: r.ref_low,
              ref_high: r.ref_high,
              ref_text: r.ref_text,
              flag: r.flag,
              observed_at: r.observed_at,
              status: "preliminary",
            })),
          );
          if (insErr) throw new Error(insErr.message);
          inserted = results.length;

          await supabaseAdmin
            .from("lab_samples")
            .update({ status: "analyzed" })
            .eq("id", sample.id);
        } catch (e) {
          error = e instanceof Error ? e.message : "Unknown error";
        }

        await supabaseAdmin.from("lab_analyzer_messages").insert({
          analyzer_id: analyzer.id,
          protocol: "astm",
          raw_payload: raw.slice(0, 500_000),
          matched_sample_id: matchedSampleId,
          status: error ? "error" : "processed",
          error,
          ip,
        });

        if (error)
          return new Response(JSON.stringify({ ok: false, error }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        return Response.json({ ok: true, inserted, sampleId: matchedSampleId });
      },
    },
  },
});
