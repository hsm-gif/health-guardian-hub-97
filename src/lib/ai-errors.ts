// Error codes returned by the clinical AI server functions, shared with the UI
// (no server import here, so components can use it).

export const AI_DISABLED_BY_CLINIC = "AI_DISABLED_BY_CLINIC";

/** Translated message for an AI error, or the raw message when it is not a known code. */
export function aiErrorMessage(
  t: (key: string) => string,
  message: string | null | undefined,
): string {
  if (message === AI_DISABLED_BY_CLINIC) return t("ai_disabled_by_clinic");
  return message || t("ai_failed");
}
