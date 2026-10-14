// SMS gateway abstraction (step É4, docs/PLAN-V2.md "Passerelle SMS"). Every
// SMS of the platform (appointment and teleconsultation reminders, lab result
// PINs, clinic campaigns) goes through an SmsProvider. Until an operator or
// aggregator contract is signed, the default "log" provider only records the
// message as simulated. A real gateway is one more SmsProvider here.

export type SmsMessage = {
  /** Recipient number as typed by users; normalised before sending. */
  to: string;
  body: string;
  /** Sender name agreed with the operator (clinic_sms_settings.sender_name). */
  sender?: string | null;
};

export type SmsSendResult =
  | { status: "sent"; providerMessageId?: string }
  | { status: "simulated" }
  | { status: "failed"; error: string };

export interface SmsProvider {
  readonly name: string;
  send(message: SmsMessage): Promise<SmsSendResult>;
}

/** Default provider: nothing leaves the platform, the message is only logged. */
export const logSmsProvider: SmsProvider = {
  name: "log",
  async send() {
    return { status: "simulated" };
  },
};

/** Provider selected by the SMS_PROVIDER environment variable ("log" by default). */
export function getSmsProvider(name: string | undefined = process.env.SMS_PROVIDER): SmsProvider {
  switch ((name ?? "log").trim().toLowerCase()) {
    case "":
    case "log":
      return logSmsProvider;
    default:
      // Unknown or not yet integrated gateway: never fail the caller, never send.
      console.warn(`SMS_PROVIDER "${name}" inconnu : fournisseur « journal » utilisé.`);
      return logSmsProvider;
  }
}

/**
 * Algerian numbers to E.164 (+213…): 0661 23 45 67, 00213 661…, +213 (0)661…
 * Mobile numbers have 9 digits after the country code (5, 6 or 7 first);
 * landlines have 8. Returns null when the number cannot be an Algerian one.
 */
export function normalizeDzPhone(raw: string): string | null {
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = "213" + digits.slice(1);
  if (!digits.startsWith("213")) return null;
  let national = digits.slice(3);
  if (national.startsWith("0")) national = national.slice(1);
  const mobile = /^[567]\d{8}$/.test(national);
  const landline = /^[2-4]\d{7}$/.test(national);
  return mobile || landline ? `+213${national}` : null;
}
