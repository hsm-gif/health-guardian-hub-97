// Server wiring of the mail/v1 gateway (prototype mounted in the portal at
// /api/mail/v1): MediLink session, role and verification checks, the
// account's mailbox, and the mail server configuration (MAIL_* variables,
// docs/MESSAGERIE-PROTOTYPE.md). Loaded on demand by the API route only.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { MODULES, isModuleOn } from "@/modules/registry";
import { DEFAULT_QUOTA_BYTES, createServerMailbox, mailAddressFor } from "./accounts";
import { JmapClient, MailGatewayError } from "./jmap";
import { dispatch, type MailAccountRow, type MailContext } from "./router";
import { MailService } from "./service";

const MAIL = MODULES.find((m) => m.id === "mail")!;

const json = (status: number, error: string) =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function config() {
  const env = process.env;
  const baseUrl = env.MAIL_JMAP_URL;
  const master = env.MAIL_MASTER_USER;
  const masterSecret = env.MAIL_MASTER_SECRET;
  const adminUser = env.MAIL_ADMIN_USER;
  const adminSecret = env.MAIL_ADMIN_SECRET;
  if (!baseUrl || !master || !masterSecret || !adminUser || !adminSecret) return null;
  return {
    baseUrl,
    master,
    masterSecret,
    admin: { baseUrl, user: adminUser, secret: adminSecret },
    domain: (env.MAIL_DOMAIN || "medilink.local").toLowerCase(),
  };
}

/** Claims of an access token already verified by Supabase (getUser). */
function claims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part + "===".slice((part.length + 3) % 4)));
  } catch {
    return {};
  }
}

export async function handleMailApi(request: Request, path: string): Promise<Response> {
  // The module is off unless switched on, server side as in the browser.
  if (!isModuleOn(MAIL, process.env)) return json(404, "mail_err_not_found");
  const cfg = config();
  if (!cfg) return json(503, "mail_err_not_configured");

  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json(401, "mail_err_auth");
  const { data: auth } = await supabaseAdmin.auth.getUser(token);
  const user = auth?.user;
  if (!user) return json(401, "mail_err_auth");
  // Professionals use two-factor authentication (É7): the gateway asks for it too.
  if (claims(token).aal !== "aal2") return json(403, "mail_err_mfa");

  const [{ data: roleRows }, { data: profile }, { data: account }] = await Promise.all([
    supabaseAdmin.from("user_roles").select("role").eq("user_id", user.id),
    supabaseAdmin
      .from("profiles")
      .select("full_name, verification_status")
      .eq("id", user.id)
      .maybeSingle(),
    supabaseAdmin
      .from("mail_accounts")
      .select("address, display_name, quota_bytes, status")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);
  const roles: string[] = (roleRows ?? []).map((r) => r.role);
  if (!MAIL.roles.some((r) => roles.includes(r))) return json(403, "mail_err_forbidden");
  // Doctors and pharmacists get a mailbox once an administrator verified them.
  const needsVerification = roles.includes("doctor") || roles.includes("pharmacist");
  if (needsVerification && profile?.verification_status !== "verified")
    return json(403, "mail_err_not_verified");
  if (account && account.status === "suspended") return json(403, "mail_err_suspended");

  const external = process.env.MAIL_ALLOW_EXTERNAL === "on";
  const ctx: MailContext = {
    account: account ?? null,
    canSendTo: (email) => external || email.toLowerCase().endsWith(`@${cfg.domain}`),
    service: (row: MailAccountRow) =>
      new MailService(
        new JmapClient({
          baseUrl: cfg.baseUrl,
          // Stalwart master user: the gateway opens the account's own mailbox.
          username: `${row.address}%${cfg.master}`,
          password: cfg.masterSecret,
        }),
      ),
    provision: async () => {
      const displayName = (profile?.full_name || user.email || "MediLink").slice(0, 160);
      const local = mailAddressFor(displayName, cfg.domain, new Set())
        .split("@")[0]
        .replace(/\d+$/, "");
      const { data: same } = await supabaseAdmin
        .from("mail_accounts")
        .select("address")
        .like("address", `${local}%@${cfg.domain}`);
      const address = mailAddressFor(
        displayName,
        cfg.domain,
        new Set((same ?? []).map((r) => r.address)),
      );
      await createServerMailbox(cfg.admin, {
        address,
        displayName,
        quotaBytes: DEFAULT_QUOTA_BYTES,
      });
      const row = {
        user_id: user.id,
        address,
        display_name: displayName,
        quota_bytes: DEFAULT_QUOTA_BYTES,
      };
      const { error } = await supabaseAdmin.from("mail_accounts").insert(row);
      if (error) throw new MailGatewayError(409, "mail_err_exists", error.message);
      await supabaseAdmin.from("audit_log").insert({
        user_id: user.id,
        action: "mail_account_created",
        target_table: "mail_accounts",
        target_id: user.id,
        payload: { address },
      });
      return row;
    },
  };
  // A suspended-to-read-only account reads but does not send (PLAN-V2 B.6).
  if (account?.status === "read_only" && request.method !== "GET" && request.method !== "PATCH")
    return json(403, "mail_err_read_only");

  return dispatch(request, path, ctx);
}
