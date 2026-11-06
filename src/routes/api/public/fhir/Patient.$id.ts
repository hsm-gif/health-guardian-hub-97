import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { verifyFhirPartnerKey } from "@/lib/fhir-auth.server";
import { effectiveFhirScopes } from "@/lib/fhir-grants";
import { buildPatientBundle, patientToFhir } from "@/lib/fhir-mapping";

const fhirJson = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/fhir+json" },
  });

// Same answer for an unknown patient and for a patient who gave no consent:
// a partner cannot learn whether a record exists.
const notFound = () =>
  fhirJson(
    { resourceType: "OperationOutcome", issue: [{ severity: "error", code: "not-found" }] },
    404,
  );

export const Route = createFileRoute("/api/public/fhir/Patient/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const partner = await verifyFhirPartnerKey(request.headers.get("authorization"));
        if (!partner || !partner.scopes.includes("Patient.read")) {
          return fhirJson(
            {
              resourceType: "OperationOutcome",
              issue: [
                { severity: "error", code: "security", diagnostics: "Invalid or missing API key" },
              ],
            },
            401,
          );
        }

        const { data: patient, error } = await supabaseAdmin
          .from("patients")
          .select("*")
          .eq("id", params.id)
          .maybeSingle();
        if (error || !patient?.user_id) return notFound();

        // Medical secrecy: only on the patient's own, live consent to this partner.
        const { data: grant } = await supabaseAdmin
          .from("fhir_patient_grants")
          .select("scopes,expires_at,revoked_at")
          .eq("patient_user_id", patient.user_id)
          .eq("partner_id", partner.id)
          .maybeSingle();
        const scopes = effectiveFhirScopes(partner.scopes, grant);
        if (!scopes) return notFound();

        // Traced for the patient, who reads their own audit entries.
        await supabaseAdmin.from("audit_log").insert({
          user_id: patient.user_id,
          action: "fhir_patient_read",
          target_table: "patients",
          target_id: patient.id,
          payload: { partner_id: partner.id, partner_name: partner.name, scopes },
        });

        const withVisits = scopes.includes("Encounter.read");
        const withPrescriptions = scopes.includes("MedicationRequest.read");
        if (!withVisits && !withPrescriptions) {
          return fhirJson(patientToFhir(patient), 200);
        }

        const [{ data: visits }, { data: prescriptions }] = await Promise.all([
          withVisits
            ? supabaseAdmin.from("visits").select("*").eq("patient_id", patient.id)
            : Promise.resolve({ data: [] }),
          withPrescriptions
            ? supabaseAdmin.from("prescriptions").select("*").eq("patient_id", patient.id)
            : Promise.resolve({ data: [] }),
        ]);

        const bundle = buildPatientBundle({
          patient,
          visits: visits ?? [],
          prescriptions: prescriptions ?? [],
        });
        return fhirJson(bundle, 200);
      },
    },
  },
});
