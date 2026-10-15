// Minimal JMAP client (RFC 8620 core, RFC 8621 mail) used by the gateway to
// talk to the mail server. The fetch function is injected, so the unit tests
// run the gateway against an in-memory JMAP server.

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type JmapCredentials = {
  /** Base URL of the server, e.g. http://127.0.0.1:8088 */
  baseUrl: string;
  username: string;
  password: string;
};

export type JmapSession = {
  apiUrl: string;
  downloadUrl: string;
  uploadUrl: string;
  accountId: string;
  capabilities: string[];
};

export type MethodCall = [name: string, args: Record<string, unknown>, callId: string];
export type MethodResponse = [name: string, args: Record<string, unknown>, callId: string];

export const USING = [
  "urn:ietf:params:jmap:core",
  "urn:ietf:params:jmap:mail",
  "urn:ietf:params:jmap:submission",
];
const QUOTA = "urn:ietf:params:jmap:quota";

/** Error of the gateway: an HTTP status and a translation key for the webmail. */
export class MailGatewayError extends Error {
  constructor(
    public status: number,
    public key: string,
    message?: string,
  ) {
    super(message ?? key);
  }
}

const SESSION_TTL_MS = 5 * 60_000;
const sessions = new Map<string, { at: number; session: JmapSession }>();

/** Server URLs are often absolute with the public host: keep only their path. */
function onBase(baseUrl: string, url: string): string {
  try {
    const u = new URL(url, baseUrl);
    return new URL(u.pathname + u.search, baseUrl)
      .toString()
      .replace(/%7B/g, "{")
      .replace(/%7D/g, "}");
  } catch {
    return url;
  }
}

export class JmapClient {
  constructor(
    private creds: JmapCredentials,
    private fetchImpl: FetchLike = (i, init) => fetch(i, init),
  ) {}

  private headers(extra: Record<string, string> = {}) {
    const bytes = new TextEncoder().encode(`${this.creds.username}:${this.creds.password}`);
    const basic = btoa(String.fromCharCode(...bytes));
    return { Authorization: `Basic ${basic}`, ...extra };
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        ...init,
        headers: this.headers(init.headers as Record<string, string>),
      });
    } catch (e) {
      throw new MailGatewayError(502, "mail_err_unreachable", (e as Error).message);
    }
    if (res.status === 401 || res.status === 403)
      throw new MailGatewayError(502, "mail_err_server_auth", `JMAP ${res.status}`);
    if (res.status === 413) throw new MailGatewayError(413, "mail_err_too_large");
    if (!res.ok) throw new MailGatewayError(502, "mail_err_server", `JMAP ${res.status}`);
    return res;
  }

  async session(): Promise<JmapSession> {
    const key = `${this.creds.baseUrl}|${this.creds.username}`;
    const cached = sessions.get(key);
    if (cached && Date.now() - cached.at < SESSION_TTL_MS) return cached.session;
    const res = await this.request(`${this.creds.baseUrl.replace(/\/$/, "")}/.well-known/jmap`);
    const s = (await res.json()) as {
      apiUrl: string;
      downloadUrl: string;
      uploadUrl: string;
      primaryAccounts: Record<string, string>;
      capabilities: Record<string, unknown>;
    };
    const accountId = s.primaryAccounts?.["urn:ietf:params:jmap:mail"];
    if (!accountId) throw new MailGatewayError(502, "mail_err_server", "no mail account");
    const session: JmapSession = {
      apiUrl: onBase(this.creds.baseUrl, s.apiUrl),
      downloadUrl: onBase(this.creds.baseUrl, s.downloadUrl),
      uploadUrl: onBase(this.creds.baseUrl, s.uploadUrl),
      accountId,
      capabilities: Object.keys(s.capabilities ?? {}),
    };
    sessions.set(key, { at: Date.now(), session });
    return session;
  }

  /** Runs method calls in one request; a method error becomes a gateway error. */
  async call(calls: MethodCall[], extraUsing: string[] = []): Promise<MethodResponse[]> {
    const s = await this.session();
    const res = await this.request(s.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ using: [...USING, ...extraUsing], methodCalls: calls }),
    });
    const body = (await res.json()) as { methodResponses: MethodResponse[] };
    for (const [name, args] of body.methodResponses ?? []) {
      if (name === "error") {
        const type = String(args.type ?? "serverFail");
        if (type === "overQuota") throw new MailGatewayError(507, "mail_err_quota");
        throw new MailGatewayError(502, "mail_err_server", type);
      }
    }
    return body.methodResponses ?? [];
  }

  async accountId(): Promise<string> {
    return (await this.session()).accountId;
  }

  async supportsQuota(): Promise<boolean> {
    return (await this.session()).capabilities.includes(QUOTA);
  }

  async upload(
    data: ArrayBuffer | Uint8Array,
    type: string,
  ): Promise<{ blobId: string; size: number; type: string }> {
    const s = await this.session();
    const url = s.uploadUrl.replace("{accountId}", encodeURIComponent(s.accountId));
    const res = await this.request(url, {
      method: "POST",
      headers: { "Content-Type": type || "application/octet-stream" },
      body: data as BodyInit,
    });
    return (await res.json()) as { blobId: string; size: number; type: string };
  }

  async download(blobId: string, name: string, type: string): Promise<Response> {
    const s = await this.session();
    const url = s.downloadUrl
      .replace("{accountId}", encodeURIComponent(s.accountId))
      .replace("{blobId}", encodeURIComponent(blobId))
      .replace("{name}", encodeURIComponent(name))
      .replace("{type}", encodeURIComponent(type));
    return this.request(url);
  }
}

export const QUOTA_CAPABILITY = QUOTA;

/** Arguments of the response to a call id. */
export function resultOf(responses: MethodResponse[], callId: string): Record<string, unknown> {
  const r = responses.find(([, , id]) => id === callId);
  if (!r) throw new MailGatewayError(502, "mail_err_server", `missing ${callId}`);
  return r[1];
}
