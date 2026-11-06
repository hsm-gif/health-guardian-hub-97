// FHIR access on the patient's consent (docs/PLAN-PERFECTIONNEMENT.md, P1 / S2).
// Pure helpers shared by the FHIR endpoint, the consent screen and the unit tests.

export const FHIR_SCOPES = ["Patient.read", "Encounter.read", "MedicationRequest.read"] as const;
export type FhirScope = (typeof FHIR_SCOPES)[number];

export type FhirGrant = {
  scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
};

/**
 * Scopes a partner may use on a patient: those its key allows AND the patient
 * granted. Null when there is no live consent, or when Patient.read is not
 * part of the result (nothing can be read without it).
 */
export function effectiveFhirScopes(
  partnerScopes: string[],
  grant: FhirGrant | null | undefined,
  now: Date = new Date(),
): FhirScope[] | null {
  if (!grant || grant.revoked_at) return null;
  if (grant.expires_at && new Date(grant.expires_at).getTime() <= now.getTime()) return null;
  const scopes = FHIR_SCOPES.filter((s) => partnerScopes.includes(s) && grant.scopes.includes(s));
  return scopes.includes("Patient.read") ? scopes : null;
}

/** Consent scopes as stored: known scopes only, Patient.read always included. */
export function normalizeGrantScopes(scopes: string[]): FhirScope[] {
  return FHIR_SCOPES.filter((s) => s === "Patient.read" || scopes.includes(s));
}
