// HTTP side of the mail/v1 contract: matches "METHOD /path" to its handler,
// validates the input and turns gateway errors into JSON. Authentication and
// the account come from the caller (server.ts), so this file is testable
// without Supabase (tests/unit/mail-gateway.test.mjs).
import { z } from "zod";
import {
  MAIL_OPERATIONS,
  MAX_ATTACHMENT_BYTES,
  type MailAccount,
  type MailOperation,
} from "../contract/types";
import { MailGatewayError } from "./jmap";
import type { MailService } from "./service";
import { log } from "@/lib/log";

export type MailAccountRow = { address: string; display_name: string; quota_bytes: number };

export type MailContext = {
  account: MailAccountRow | null;
  /** Logged in as the account's mailbox. */
  service: (account: MailAccountRow) => MailService;
  /** Creates the mailbox of the signed-in professional. */
  provision: () => Promise<MailAccountRow>;
  /** Recipients the gateway may send to (the prototype stays on its domain). */
  canSendTo?: (email: string) => boolean;
};

type Req = {
  params: Record<string, string>;
  query: URLSearchParams;
  request: Request;
};
type Handler = (req: Req, ctx: MailContext) => Promise<Response>;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const fail = (status: number, error: string) => json({ error }, status);

function needAccount(ctx: MailContext): MailAccountRow {
  if (!ctx.account) throw new MailGatewayError(404, "mail_err_no_account");
  return ctx.account;
}

async function body<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new MailGatewayError(400, "mail_err_invalid");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new MailGatewayError(400, "mail_err_invalid", parsed.error.message);
  return parsed.data;
}

async function accountView(ctx: MailContext, row: MailAccountRow): Promise<MailAccount> {
  const service = ctx.service(row);
  const [identity, quota] = await Promise.all([
    service.identity().catch(() => null),
    service.quota(row.quota_bytes),
  ]);
  return {
    address: row.address,
    displayName: row.display_name,
    signature: identity?.textSignature ?? "",
    quota,
  };
}

const id = z.string().min(1).max(256);
const emails = z.array(z.string().trim().email().max(320)).max(50);
const ROLE = z.enum(["inbox", "sent", "drafts", "trash", "junk", "archive"]);

const outgoing = z
  .object({
    to: emails,
    cc: emails.optional(),
    bcc: emails.optional(),
    subject: z.string().max(500),
    text: z.string().max(200_000),
    inReplyTo: id.nullable().optional(),
    attachments: z
      .array(z.object({ blobId: id, name: z.string().min(1).max(255), type: z.string().max(255) }))
      .max(20)
      .optional(),
    draft: z.boolean().optional(),
  })
  .refine((m) => m.draft || m.to.length + (m.cc?.length ?? 0) + (m.bcc?.length ?? 0) > 0, {
    message: "mail_err_recipients",
  });

export const ROUTES: Record<MailOperation, Handler> = {
  "GET /account": async (_r, ctx) => json(await accountView(ctx, needAccount(ctx))),
  "POST /account": async (_r, ctx) => {
    if (ctx.account) return fail(409, "mail_err_exists");
    return json(await accountView(ctx, await ctx.provision()), 201);
  },
  "PUT /account/signature": async ({ request }, ctx) => {
    const row = needAccount(ctx);
    const { signature } = await body(request, z.object({ signature: z.string().max(2000) }));
    await ctx.service(row).setSignature(signature.trim());
    return json(await accountView(ctx, row));
  },
  "GET /mailboxes": async (_r, ctx) => json(await ctx.service(needAccount(ctx)).mailboxes()),
  "GET /threads": async ({ query }, ctx) => {
    const mailbox = query.get("mailbox");
    if (!mailbox || mailbox.length > 256) return fail(400, "mail_err_invalid");
    const position = Math.max(0, Number(query.get("position") ?? 0) || 0);
    const limit = Math.min(100, Math.max(1, Number(query.get("limit") ?? 30) || 30));
    const q = (query.get("q") ?? "").slice(0, 500);
    return json(await ctx.service(needAccount(ctx)).threads(mailbox, q, position, limit));
  },
  "GET /threads/{threadId}": async ({ params }, ctx) =>
    json(await ctx.service(needAccount(ctx)).thread(params.threadId)),
  "GET /messages/{messageId}": async ({ params }, ctx) =>
    json(await ctx.service(needAccount(ctx)).message(params.messageId)),
  "PATCH /messages/{messageId}": async ({ params, request }, ctx) => {
    const upd = await body(
      request,
      z
        .object({
          unread: z.boolean().optional(),
          flagged: z.boolean().optional(),
          moveTo: ROLE.optional(),
        })
        .strict(),
    );
    return json(await ctx.service(needAccount(ctx)).update(params.messageId, upd));
  },
  "DELETE /messages/{messageId}": async ({ params }, ctx) => {
    await ctx.service(needAccount(ctx)).remove(params.messageId);
    return new Response(null, { status: 204 });
  },
  "POST /messages": async ({ request }, ctx) => {
    const row = needAccount(ctx);
    const out = await body(request, outgoing);
    const recipients = [...out.to, ...(out.cc ?? []), ...(out.bcc ?? [])];
    if (!out.draft && ctx.canSendTo && !recipients.every(ctx.canSendTo))
      return fail(400, "mail_err_external_disabled");
    const created = await ctx
      .service(row)
      .send(out, { name: row.display_name, email: row.address });
    return json({ id: created }, 201);
  },
  "POST /blobs": async ({ request, query }, ctx) => {
    const row = needAccount(ctx);
    const name = (query.get("name") ?? "").trim().slice(0, 255);
    if (!name) return fail(400, "mail_err_invalid");
    const declared = Number(request.headers.get("content-length") ?? 0);
    if (declared > MAX_ATTACHMENT_BYTES) return fail(413, "mail_err_too_large");
    const data = new Uint8Array(await request.arrayBuffer());
    if (data.byteLength > MAX_ATTACHMENT_BYTES) return fail(413, "mail_err_too_large");
    const type = request.headers.get("content-type") || "application/octet-stream";
    const up = await ctx.service(row).upload(data, type);
    return json({ blobId: up.blobId, name, type: up.type || type, size: up.size }, 201);
  },
  "GET /blobs/{blobId}": async ({ params, query }, ctx) => {
    const row = needAccount(ctx);
    const name = (query.get("name") || "piece-jointe").slice(0, 255);
    const type = query.get("type") || "application/octet-stream";
    const res = await ctx.service(row).download(params.blobId, name, type);
    // Always a download, never rendered by the portal's origin.
    return new Response(res.body, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  },
};

const PATTERNS = MAIL_OPERATIONS.map((op) => {
  const [method, path] = op.split(" ");
  const names: string[] = [];
  const re = new RegExp(
    `^${path.replace(/\{(\w+)\}/g, (_m, n: string) => (names.push(n), "([^/]+)"))}$`,
  );
  return { op, method, re, names };
});

export function matchRoute(
  method: string,
  path: string,
): { op: MailOperation; params: Record<string, string> } | null {
  for (const p of PATTERNS) {
    if (p.method !== method) continue;
    const m = p.re.exec(path);
    if (m)
      return {
        op: p.op,
        params: Object.fromEntries(p.names.map((n, i) => [n, decodeURIComponent(m[i + 1])])),
      };
  }
  return null;
}

/** Handles one request; `path` is relative to /api/mail/v1 ("/threads"). */
export async function dispatch(
  request: Request,
  path: string,
  ctx: MailContext,
): Promise<Response> {
  const route = matchRoute(request.method, `/${path.replace(/^\/+|\/+$/g, "")}`);
  if (!route) return fail(404, "mail_err_not_found");
  try {
    return await ROUTES[route.op](
      { params: route.params, query: new URL(request.url).searchParams, request },
      ctx,
    );
  } catch (e) {
    if (e instanceof MailGatewayError) return fail(e.status, e.key);
    log.error("mail_gateway_failed", e, { op: route.op });
    return fail(500, "mail_err_server");
  }
}
