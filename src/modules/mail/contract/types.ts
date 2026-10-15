// Contract mail/v1 (PLAN-V2 B.3): the only thing the portal knows about mail.
// Mirrors mail-v1.openapi.json (tests/unit/mail-gateway.test.mjs checks that
// every operation of the contract has a handler). The gateway implements it
// on a JMAP server (Stalwart); another server would only change the gateway.

export const MAIL_API_BASE = "/api/mail/v1";

export type MailAddress = { name: string | null; email: string };

export type MailboxRole = "inbox" | "sent" | "drafts" | "trash" | "junk" | "archive";

export type Mailbox = {
  id: string;
  name: string;
  role: MailboxRole | null;
  total: number;
  unread: number;
};

export type Quota = { used: number; limit: number };

export type MailAccount = {
  address: string;
  displayName: string;
  signature: string;
  quota: Quota;
};

export type ThreadSummary = {
  threadId: string;
  /** Latest message of the conversation in the listed mailbox. */
  emailId: string;
  subject: string;
  from: MailAddress[];
  preview: string;
  receivedAt: string;
  unread: boolean;
  flagged: boolean;
  hasAttachment: boolean;
  count: number;
};

export type ThreadPage = { items: ThreadSummary[]; total: number; position: number };

export type Attachment = { blobId: string; name: string | null; type: string; size: number };

export type Message = {
  id: string;
  threadId: string;
  mailboxIds: string[];
  messageId: string | null;
  from: MailAddress[];
  to: MailAddress[];
  cc: MailAddress[];
  subject: string;
  receivedAt: string;
  /** HTML as received: the client sanitises it before display. */
  html: string | null;
  text: string | null;
  attachments: Attachment[];
  unread: boolean;
  flagged: boolean;
};

export type Thread = { id: string; messages: Message[] };

export type MessageUpdate = {
  unread?: boolean;
  flagged?: boolean;
  /** Move to the mailbox of this role (archive, junk, inbox…). */
  moveTo?: MailboxRole;
};

export type OutgoingMessage = {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  text: string;
  /** Message replied to (threading headers). */
  inReplyTo?: string | null;
  attachments?: { blobId: string; name: string; type: string }[];
  /** Saved as a draft instead of sent. */
  draft?: boolean;
};

export type UploadedBlob = { blobId: string; name: string; type: string; size: number };

export type MailError = {
  /** Translation key shown by the webmail (mail_err_*). */
  error: string;
  message?: string;
};

/** Operations of the contract, "METHOD path" as in the OpenAPI document. */
export const MAIL_OPERATIONS = [
  "GET /account",
  "POST /account",
  "PUT /account/signature",
  "GET /mailboxes",
  "GET /threads",
  "GET /threads/{threadId}",
  "GET /messages/{messageId}",
  "PATCH /messages/{messageId}",
  "DELETE /messages/{messageId}",
  "POST /messages",
  "POST /blobs",
  "GET /blobs/{blobId}",
] as const;
export type MailOperation = (typeof MAIL_OPERATIONS)[number];

/** Largest attachment accepted (PLAN-V2 B.4: up to 25 MB). */
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
