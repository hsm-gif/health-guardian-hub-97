// The mail/v1 operations on a JMAP server (RFC 8621). One instance per
// request, logged in as the mailbox of the signed-in account: nothing here
// takes a mailbox or an account from the caller.
import type {
  Attachment,
  MailAddress,
  Mailbox,
  MailboxRole,
  Message,
  MessageUpdate,
  OutgoingMessage,
  Quota,
  Thread,
  ThreadPage,
  ThreadSummary,
} from "../contract/types";
import { MailGatewayError, QUOTA_CAPABILITY, resultOf, type JmapClient } from "./jmap";
import { mailboxFilter } from "./search";

const ROLES: readonly MailboxRole[] = ["inbox", "sent", "drafts", "trash", "junk", "archive"];

const SUMMARY_PROPS = [
  "id",
  "threadId",
  "mailboxIds",
  "keywords",
  "from",
  "subject",
  "preview",
  "receivedAt",
  "hasAttachment",
];
const FULL_PROPS = [
  "id",
  "threadId",
  "mailboxIds",
  "keywords",
  "messageId",
  "references",
  "from",
  "to",
  "cc",
  "subject",
  "receivedAt",
  "htmlBody",
  "textBody",
  "bodyValues",
  "attachments",
];

type JEmail = {
  id: string;
  threadId: string;
  mailboxIds?: Record<string, boolean>;
  keywords?: Record<string, boolean>;
  messageId?: string[] | null;
  references?: string[] | null;
  from?: MailAddress[] | null;
  to?: MailAddress[] | null;
  cc?: MailAddress[] | null;
  subject?: string | null;
  preview?: string;
  receivedAt: string;
  hasAttachment?: boolean;
  htmlBody?: { partId: string; type: string }[];
  textBody?: { partId: string; type: string }[];
  bodyValues?: Record<string, { value: string }>;
  attachments?: { blobId: string; name: string | null; type: string; size: number }[];
};

const addresses = (a: MailAddress[] | null | undefined): MailAddress[] =>
  (a ?? []).map((x) => ({ name: x.name ?? null, email: x.email }));

function bodyOf(e: JEmail, parts: JEmail["htmlBody"], type: string): string | null {
  const values = (parts ?? [])
    .filter((p) => p.type === type)
    .map((p) => e.bodyValues?.[p.partId]?.value)
    .filter((v): v is string => typeof v === "string");
  return values.length ? values.join("\n") : null;
}

export function toMessage(e: JEmail): Message {
  return {
    id: e.id,
    threadId: e.threadId,
    mailboxIds: Object.keys(e.mailboxIds ?? {}),
    messageId: e.messageId?.[0] ?? null,
    from: addresses(e.from),
    to: addresses(e.to),
    cc: addresses(e.cc),
    subject: e.subject ?? "",
    receivedAt: e.receivedAt,
    html: bodyOf(e, e.htmlBody, "text/html"),
    text: bodyOf(e, e.textBody, "text/plain"),
    attachments: (e.attachments ?? []).map((a): Attachment => ({
      blobId: a.blobId,
      name: a.name,
      type: a.type,
      size: a.size,
    })),
    unread: !e.keywords?.$seen,
    flagged: !!e.keywords?.$flagged,
  };
}

/** Signature appended to a sent message, after the usual "-- " separator. */
export function withSignature(text: string, signature: string | null | undefined): string {
  const sig = (signature ?? "").trim();
  return sig ? `${text.replace(/\s+$/, "")}\n\n-- \n${sig}` : text;
}

export class MailService {
  constructor(private jmap: JmapClient) {}

  private async account() {
    return this.jmap.accountId();
  }

  async mailboxes(): Promise<Mailbox[]> {
    const accountId = await this.account();
    const r = await this.jmap.call([["Mailbox/get", { accountId, ids: null }, "m"]]);
    const list = (resultOf(r, "m").list ?? []) as {
      id: string;
      name: string;
      role: string | null;
      totalEmails?: number;
      unreadEmails?: number;
      totalThreads?: number;
      unreadThreads?: number;
      sortOrder?: number;
    }[];
    const rank = (role: string | null) => {
      const i = ROLES.indexOf(role as MailboxRole);
      return i < 0 ? ROLES.length : i;
    };
    return list
      .map((m) => ({
        id: m.id,
        name: m.name,
        role: (ROLES as readonly string[]).includes(m.role ?? "") ? (m.role as MailboxRole) : null,
        total: m.totalThreads ?? m.totalEmails ?? 0,
        unread: m.unreadThreads ?? m.unreadEmails ?? 0,
      }))
      .sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name));
  }

  async mailboxByRole(role: MailboxRole): Promise<string> {
    const box = (await this.mailboxes()).find((m) => m.role === role);
    if (!box) throw new MailGatewayError(502, "mail_err_server", `no ${role} mailbox`);
    return box.id;
  }

  async threads(
    mailboxId: string,
    q: string | null,
    position = 0,
    limit = 30,
  ): Promise<ThreadPage> {
    const accountId = await this.account();
    const r = await this.jmap.call([
      [
        "Email/query",
        {
          accountId,
          filter: mailboxFilter(mailboxId, q),
          sort: [{ property: "receivedAt", isAscending: false }],
          collapseThreads: true,
          position,
          limit: Math.min(100, Math.max(1, limit)),
          calculateTotal: true,
        },
        "q",
      ],
      [
        "Email/get",
        {
          accountId,
          "#ids": { resultOf: "q", name: "Email/query", path: "/ids" },
          properties: SUMMARY_PROPS,
        },
        "e",
      ],
      [
        "Thread/get",
        { accountId, "#ids": { resultOf: "e", name: "Email/get", path: "/list/*/threadId" } },
        "t",
      ],
    ]);
    const query = resultOf(r, "q");
    const emails = (resultOf(r, "e").list ?? []) as JEmail[];
    const threads = (resultOf(r, "t").list ?? []) as { id: string; emailIds: string[] }[];
    const size = new Map(threads.map((t) => [t.id, t.emailIds.length]));
    const order = (query.ids ?? []) as string[];
    const items: ThreadSummary[] = order
      .map((id) => emails.find((e) => e.id === id))
      .filter((e): e is JEmail => !!e)
      .map((e) => ({
        threadId: e.threadId,
        emailId: e.id,
        subject: e.subject ?? "",
        from: addresses(e.from),
        preview: e.preview ?? "",
        receivedAt: e.receivedAt,
        unread: !e.keywords?.$seen,
        flagged: !!e.keywords?.$flagged,
        hasAttachment: !!e.hasAttachment,
        count: size.get(e.threadId) ?? 1,
      }));
    return {
      items,
      total: Number(query.total ?? items.length),
      position: Number(query.position ?? position),
    };
  }

  async thread(threadId: string): Promise<Thread> {
    const accountId = await this.account();
    const r = await this.jmap.call([
      ["Thread/get", { accountId, ids: [threadId] }, "t"],
      [
        "Email/get",
        {
          accountId,
          "#ids": { resultOf: "t", name: "Thread/get", path: "/list/*/emailIds" },
          properties: FULL_PROPS,
          fetchHTMLBodyValues: true,
          fetchTextBodyValues: true,
          maxBodyValueBytes: 1_000_000,
        },
        "e",
      ],
    ]);
    const thread = ((resultOf(r, "t").list ?? []) as { id: string; emailIds: string[] }[])[0];
    if (!thread) throw new MailGatewayError(404, "mail_err_not_found");
    const emails = (resultOf(r, "e").list ?? []) as JEmail[];
    const messages = thread.emailIds
      .map((id) => emails.find((e) => e.id === id))
      .filter((e): e is JEmail => !!e)
      .map(toMessage);
    return { id: thread.id, messages };
  }

  private async email(id: string, properties = FULL_PROPS): Promise<JEmail> {
    const accountId = await this.account();
    const r = await this.jmap.call([
      [
        "Email/get",
        {
          accountId,
          ids: [id],
          properties,
          fetchHTMLBodyValues: true,
          fetchTextBodyValues: true,
          maxBodyValueBytes: 1_000_000,
        },
        "e",
      ],
    ]);
    const e = ((resultOf(r, "e").list ?? []) as JEmail[])[0];
    if (!e) throw new MailGatewayError(404, "mail_err_not_found");
    return e;
  }

  async message(id: string): Promise<Message> {
    return toMessage(await this.email(id));
  }

  private async set(args: Record<string, unknown>) {
    const accountId = await this.account();
    const r = await this.jmap.call([["Email/set", { accountId, ...args }, "s"]]);
    const res = resultOf(r, "s");
    const failed = { ...(res.notUpdated as object), ...(res.notDestroyed as object) };
    if (Object.keys(failed).length) {
      const err = Object.values(failed)[0] as { type?: string };
      if (err?.type === "notFound") throw new MailGatewayError(404, "mail_err_not_found");
      throw new MailGatewayError(502, "mail_err_server", err?.type);
    }
    return res;
  }

  async update(id: string, upd: MessageUpdate): Promise<Message> {
    const patch: Record<string, unknown> = {};
    if (upd.unread !== undefined) patch["keywords/$seen"] = upd.unread ? null : true;
    if (upd.flagged !== undefined) patch["keywords/$flagged"] = upd.flagged ? true : null;
    if (upd.moveTo) patch.mailboxIds = { [await this.mailboxByRole(upd.moveTo)]: true };
    if (Object.keys(patch).length) await this.set({ update: { [id]: patch } });
    return this.message(id);
  }

  /** To the trash; for good when already in the trash. */
  async remove(id: string): Promise<void> {
    const trash = await this.mailboxByRole("trash");
    const e = await this.email(id, ["id", "mailboxIds"]);
    if (e.mailboxIds?.[trash]) await this.set({ destroy: [id] });
    else await this.set({ update: { [id]: { mailboxIds: { [trash]: true } } } });
  }

  async identity(): Promise<{ id: string; email: string; name: string; textSignature: string }> {
    const accountId = await this.account();
    const r = await this.jmap.call([["Identity/get", { accountId, ids: null }, "i"]]);
    const list = (resultOf(r, "i").list ?? []) as {
      id: string;
      email: string;
      name?: string;
      textSignature?: string;
    }[];
    const id = list[0];
    if (!id) throw new MailGatewayError(502, "mail_err_server", "no identity");
    return {
      id: id.id,
      email: id.email,
      name: id.name ?? "",
      textSignature: id.textSignature ?? "",
    };
  }

  async setSignature(signature: string): Promise<void> {
    const accountId = await this.account();
    const { id } = await this.identity();
    const r = await this.jmap.call([
      ["Identity/set", { accountId, update: { [id]: { textSignature: signature } } }, "i"],
    ]);
    const res = resultOf(r, "i");
    if (res.notUpdated && Object.keys(res.notUpdated as object).length)
      throw new MailGatewayError(502, "mail_err_server", "signature");
  }

  async quota(fallbackLimit: number): Promise<Quota> {
    if (await this.jmap.supportsQuota()) {
      const accountId = await this.account();
      const r = await this.jmap.call(
        [["Quota/get", { accountId, ids: null }, "q"]],
        [QUOTA_CAPABILITY],
      );
      const list = (resultOf(r, "q").list ?? []) as { used?: number; hardLimit?: number }[];
      if (list[0]) return { used: list[0].used ?? 0, limit: list[0].hardLimit ?? fallbackLimit };
    }
    return { used: 0, limit: fallbackLimit };
  }

  upload(data: Uint8Array, type: string) {
    return this.jmap.upload(data, type);
  }

  download(blobId: string, name: string, type: string) {
    return this.jmap.download(blobId, name, type);
  }

  async send(out: OutgoingMessage, from: { name: string; email: string }): Promise<string> {
    const accountId = await this.account();
    const [drafts, sent, identity] = await Promise.all([
      this.mailboxByRole("drafts"),
      out.draft ? Promise.resolve(null) : this.mailboxByRole("sent"),
      this.identity(),
    ]);
    // Threading: In-Reply-To and References from the message replied to.
    let inReplyTo: string[] | undefined;
    let references: string[] | undefined;
    if (out.inReplyTo) {
      const parent = await this.email(out.inReplyTo, ["id", "messageId", "references"]);
      if (parent.messageId?.[0]) {
        inReplyTo = [parent.messageId[0]];
        references = [...(parent.references ?? []), parent.messageId[0]];
      }
    }
    const to = (list?: string[]) => (list ?? []).map((email) => ({ email }));
    const draft = {
      mailboxIds: { [drafts]: true },
      keywords: { $draft: true, $seen: true },
      from: [{ name: from.name, email: from.email }],
      to: to(out.to),
      cc: to(out.cc),
      bcc: to(out.bcc),
      subject: out.subject,
      ...(inReplyTo ? { inReplyTo, references } : {}),
      bodyValues: { body: { value: withSignature(out.text, identity.textSignature) } },
      textBody: [{ partId: "body", type: "text/plain" }],
      attachments: (out.attachments ?? []).map((a) => ({
        blobId: a.blobId,
        type: a.type,
        name: a.name,
        disposition: "attachment",
      })),
    };
    const calls: [string, Record<string, unknown>, string][] = [
      ["Email/set", { accountId, create: { draft } }, "c"],
    ];
    if (!out.draft && sent)
      calls.push([
        "EmailSubmission/set",
        {
          accountId,
          create: { sub: { identityId: identity.id, emailId: "#draft" } },
          onSuccessUpdateEmail: {
            "#sub": {
              [`mailboxIds/${drafts}`]: null,
              [`mailboxIds/${sent}`]: true,
              "keywords/$draft": null,
            },
          },
        },
        "s",
      ]);
    const r = await this.jmap.call(calls);
    const created = resultOf(r, "c");
    const email = (created.created as Record<string, { id: string }> | undefined)?.draft;
    if (!email) {
      const err = (created.notCreated as Record<string, { type?: string }> | undefined)?.draft;
      if (err?.type === "overQuota") throw new MailGatewayError(507, "mail_err_quota");
      if (err?.type === "tooLarge") throw new MailGatewayError(413, "mail_err_too_large");
      throw new MailGatewayError(400, "mail_err_send", err?.type);
    }
    if (!out.draft) {
      const sub = resultOf(r, "s");
      const err = (sub.notCreated as Record<string, { type?: string }> | undefined)?.sub;
      if (err) {
        if (err.type === "invalidRecipients" || err.type === "noRecipients")
          throw new MailGatewayError(400, "mail_err_recipients");
        throw new MailGatewayError(502, "mail_err_send", err.type);
      }
    }
    return email.id;
  }
}
