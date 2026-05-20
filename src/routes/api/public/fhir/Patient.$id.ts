import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyFhirPartnerKey } from "@/lib/fhir-auth.server";
import { buildPatientBundle, patientToFhir } from "@/lib/fhir-mapping";

export const Route = createFileRoute("/api/public/fhir/Patient/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const partner = await verifyFhirPartnerKey(
          request.headers.get("authorization"),
        );
        if (!partner || !partner.scopes.includes("Patient.read")) {
          return new Response(
            JSON.stringify({
              resourceType: "OperationOutcome",
              issue: [{ severity: "error", code: "security", diagnostics: "Invalid or missing API key" }],
            }),
            { status: 401, headers: { "content-type": "application/fhir+json" } },
          );
        }

        const { data: patient, error } = await supabaseAdmin
          .from("patients")
          .select("*")
          .eq("id", params.id)
          .maybeSingle();

        if (error || !patient) {
          return new Response(
            JSON.stringify({
              resourceType: "OperationOutcome",
              issue: [{ severity: "error", code: "not-found" }],
            }),
            { status: 404, headers: { "content-type": "application/fhir+json" } },
          );
        }

        // If the partner also has Encounter / MedicationRequest scopes, include them
        const wantsBundle =
          partner.scopes.includes("Encounter.read") ||
          partner.scopes.includes("MedicationRequest.read");

        if (!wantsBundle) {
          return new Response(JSON.stringify(patientToFhir(patient as any)), {
            status: 200,
            headers: { "content-type": "application/fhir+json" },
          });
        }

        const [{ data: visits }, { data: prescriptions }] = await Promise.all([
          supabaseAdmin
            .from("visits")
            .select("*")
            .eq("patient_id", patient.id),
          supabaseAdmin
            .from("prescriptions")
            .select("*")
            .eq("patient_id", patient.id),
        ]);

        const bundle = buildPatientBundle({
          patient: patient as any,
          visits: partner.scopes.includes("Encounter.read") ? ((visits as any) ?? []) : [],
          prescriptions: partner.scopes.includes("MedicationRequest.read")
            ? ((prescriptions as any) ?? [])
            : [],
        });

        return new Response(JSON.stringify(bundle), {
          status: 200,
          headers: { "content-type": "application/fhir+json" },
        });
      },
    },
  },
});
