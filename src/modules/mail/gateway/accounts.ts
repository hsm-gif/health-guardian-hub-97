// Mailboxes of professionals (PLAN-V2 B.6): address built from the name,
// 1 GB by default, created on the mail server through its admin API
// (Stalwart: POST /api/principal). The mailbox password is random and never
// stored: the gateway opens mailboxes as the server's master user.
import type { FetchLike } from "./jmap";
import { MailGatewayError } from "./jmap";

export const DEFAULT_QUOTA_BYTES = 1024 * 1024 * 1024;

/** "Karim Haddad" -> "karim.haddad"; Arabic-only names fall back to "pro". */
export function localPartFor(fullName: string | null | undefined): string {
  const base = (fullName ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/^(dr|docteur|pr)\.?\s+/, "")
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 40)
    .replace(/\.+$/, "");
  return base.length >= 2 ? base : "pro";
}

/** First free address: karim.haddad@, then karim.haddad2@, karim.haddad3@… */
export function mailAddressFor(
  fullName: string | null | undefined,
  domain: string,
  taken: ReadonlySet<string>,
): string {
  const local = localPartFor(fullName);
  for (let n = 1; n < 10_000; n++) {
    const address = `${local}${n === 1 ? "" : n}@${domain}`.toLowerCase();
    if (!taken.has(address)) return address;
  }
  throw new MailGatewayError(409, "mail_err_exists");
}

export type StalwartAdmin = {
  baseUrl: string;
  user: string;
  secret: string;
};

function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Creates the mailbox on the server (Stalwart management API). */
export async function createServerMailbox(
  admin: StalwartAdmin,
  account: { address: string; displayName: string; quotaBytes: number },
  fetchImpl: FetchLike = (i, init) => fetch(i, init),
): Promise<void> {
  const auth = btoa(
    String.fromCharCode(...new TextEncoder().encode(`${admin.user}:${admin.secret}`)),
  );
  let res: Response;
  try {
    res = await fetchImpl(`${admin.baseUrl.replace(/\/$/, "")}/api/principal`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "individual",
        name: account.address,
        description: account.displayName,
        secrets: [randomSecret()],
        emails: [account.address],
        quota: account.quotaBytes,
        roles: ["user"],
      }),
    });
  } catch (e) {
    throw new MailGatewayError(502, "mail_err_unreachable", (e as Error).message);
  }
  const out = (await res.json().catch(() => ({}))) as { error?: string; details?: string };
  if (!res.ok || out.error) {
    if (out.error === "fieldAlreadyExists") throw new MailGatewayError(409, "mail_err_exists");
    throw new MailGatewayError(502, "mail_err_server", out.error ?? `admin ${res.status}`);
  }
}
