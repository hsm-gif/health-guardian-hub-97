// Error codes returned by the clinical AI server functions, shared with the UI
// (no server import here, so components can use it).

export const AI_DISABLED_BY_CLINIC = "AI_DISABLED_BY_CLINIC";
export const AI_REFUSED_BY_PATIENT = "AI_REFUSED_BY_PATIENT";

/** Translated message for an AI error, or the raw message when it is not a known code. */
export function aiErrorMessage(
  t: (key: string) => string,
  message: string | null | undefined,
): string {
  if (message === AI_DISABLED_BY_CLINIC) return t("ai_disabled_by_clinic");
  if (message === AI_REFUSED_BY_PATIENT) return t("ai_refused_by_patient");
  if (!message) return t("ai_failed");
  // Server errors are message keys (err_ai_*, err_forbidden…): translated; other text as is.
  return /^err_[a-z0-9_]+$/.test(message) ? t(message) : message;
}
