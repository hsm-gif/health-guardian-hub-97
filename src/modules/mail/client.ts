// Browser client of the mail/v1 contract, with the MediLink session token.
import { supabase } from "@/integrations/supabase/client";
import {
  MAIL_API_BASE,
  type MailAccount,
  type Mailbox,
  type Message,
  type MessageUpdate,
  type OutgoingMessage,
  type Thread,
  type ThreadPage,
  type UploadedBlob,
} from "./contract/types";

/** Error of the gateway; `key` is a translation key (mail_err_*). */
export class MailClientError extends Error {
  constructor(
    public status: number,
    public key: string,
  ) {
    super(key);
  }
}

async function token(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new MailClientError(401, "mail_err_auth");
  return t;
}

async function send(method: string, path: string, init: RequestInit = {}): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${MAIL_API_BASE}${path}`, {
      ...init,
      method,
      headers: { Authorization: `Bearer ${await token()}`, ...(init.headers ?? {}) },
    });
  } catch {
    throw new MailClientError(0, "mail_err_unreachable");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new MailClientError(res.status, body.error ?? "mail_err_server");
  }
  return res;
}

async function json<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, {
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const enc = encodeURIComponent;

export const mailApi = {
  account: () => json<MailAccount>("GET", "/account"),
  provision: () => json<MailAccount>("POST", "/account"),
  setSignature: (signature: string) =>
    json<MailAccount>("PUT", "/account/signature", { signature }),
  mailboxes: () => json<Mailbox[]>("GET", "/mailboxes"),
  threads: (mailbox: string, q: string, position = 0, limit = 30) =>
    json<ThreadPage>(
      "GET",
      `/threads?mailbox=${enc(mailbox)}&q=${enc(q)}&position=${position}&limit=${limit}`,
    ),
  thread: (id: string) => json<Thread>("GET", `/threads/${enc(id)}`),
  message: (id: string) => json<Message>("GET", `/messages/${enc(id)}`),
  update: (id: string, upd: MessageUpdate) => json<Message>("PATCH", `/messages/${enc(id)}`, upd),
  remove: (id: string) => json<void>("DELETE", `/messages/${enc(id)}`),
  send: (out: OutgoingMessage) => json<{ id: string }>("POST", "/messages", out),
  upload: async (file: File): Promise<UploadedBlob> => {
    const res = await send("POST", `/blobs?name=${enc(file.name)}`, {
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    return (await res.json()) as UploadedBlob;
  },
  /** Downloads an attachment and hands it to the browser as a file. */
  download: async (blobId: string, name: string, type: string) => {
    const res = await send("GET", `/blobs/${enc(blobId)}?name=${enc(name)}&type=${enc(type)}`);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};
