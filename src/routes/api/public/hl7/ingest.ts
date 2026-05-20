import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyFhirPartnerKey } from "@/lib/fhir-auth.server";
import { parseHl7, hl7AdtToPatient, hl7OruToObservations } from "@/lib/fhir-mapping";

// Public ingest endpoint for HL7 v2 messages (ADT^A01, ORU^R01).
// Authenticated via Bearer API key (fhir_partners with scope "HL7.write").
export const Route = createFileRoute("/api/public/hl7/ingest")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const partner = await verifyFhirPartnerKey(
          request.headers.get("authorization"),
        );
        if (!partner || !partner.scopes.includes("HL7.write")) {
          return new Response("Unauthorized", { status: 401 });
        }

        const raw = await request.text();
        if (!raw || raw.length > 200_000) {
          return new Response("Invalid payload", { status: 400 });
        }

        let msg;
        try {
          msg = parseHl7(raw);
        } catch {
          return new Response("Parse error", { status: 400 });
        }

        // ADT^A01 → upsert patient (matched by phone, fallback create)
        if (msg.messageType.startsWith("ADT")) {
          const p = hl7AdtToPatient(msg);
          if (!p) return new Response("Missing PID", { status: 400 });

          // No doctor_id from external system — attach to partner's "service account"
          // by inserting under a sentinel doctor_id derived from partner id.
          // In practice, the partner agreement specifies a target doctor — we keep
          // it simple: require an X-Doctor-Id header.
          const doctorId = request.headers.get("x-doctor-id");
          if (!doctorId) {
            return new Response("Missing X-Doctor-Id header", { status: 400 });
          }

          const { data: existing } = p.phone
            ? await supabaseAdmin
                .from("patients")
                .select("id")
                .eq("phone", p.phone)
                .eq("doctor_id", doctorId)
                .maybeSingle()
            : { data: null };

          if (existing) {
            await supabaseAdmin
              .from("patients")
              .update({
                full_name: p.full_name,
                date_of_birth: p.date_of_birth,
                gender: p.gender,
              })
              .eq("id", existing.id);
            return Response.json({ ok: true, action: "updated", patient_id: existing.id });
          }

          const { data: inserted, error } = await supabaseAdmin
            .from("patients")
            .insert({
              doctor_id: doctorId,
              full_name: p.full_name,
              date_of_birth: p.date_of_birth,
              gender: p.gender,
              phone: p.phone,
            })
            .select("id")
            .single();
          if (error) return new Response(error.message, { status: 500 });
          return Response.json({ ok: true, action: "created", patient_id: inserted.id });
        }

        // ORU^R01 → return parsed observations (storage of lab obs is out of scope here)
        if (msg.messageType.startsWith("ORU")) {
          const obs = hl7OruToObservations(msg);
          return Response.json({ ok: true, observations: obs });
        }

        return new Response(`Unsupported message type: ${msg.messageType}`, {
          status: 415,
        });
      },
    },
  },
});
