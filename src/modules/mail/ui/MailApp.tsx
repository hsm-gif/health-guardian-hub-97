import { useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArrowLeft,
  Download,
  File as FileIcon,
  Folder,
  Forward,
  HelpCircle,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  PenSquare,
  Reply,
  ReplyAll,
  Search,
  Send,
  ShieldAlert,
  Signature,
  Star,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate, formatDateTime, formatTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { MailAddress, Mailbox, MailboxRole, Message, ThreadSummary } from "../contract/types";
import { MailClientError, mailApi } from "../client";
import { Compose } from "./Compose";
import { EMPTY_DRAFT, type ComposeDraft } from "./draft";
import { MessageBody } from "./MessageBody";
import { htmlToText, quoteText, replySubject } from "./mail-html";
import { useFileSize } from "./file-size";

// Webmail of the professional mailbox (É9 prototype, PLAN-V2 B.4): folders,
// conversations, search with operators, reading, writing, attachments,
// signature and quota. Talks only to the mail/v1 contract.

const ROLE_ICON: Record<MailboxRole, LucideIcon> = {
  inbox: Inbox,
  sent: Send,
  drafts: PenSquare,
  trash: Trash2,
  junk: ShieldAlert,
  archive: Archive,
};
const ROLE_LABEL: Record<MailboxRole, string> = {
  inbox: "mail_box_inbox",
  sent: "mail_box_sent",
  drafts: "mail_box_drafts",
  trash: "mail_box_trash",
  junk: "mail_box_junk",
  archive: "mail_box_archive",
};

const errKey = (e: unknown) => (e instanceof MailClientError ? e.key : "mail_err_server");
const bodyText = (m: Message) => m.text ?? (m.html ? htmlToText(m.html) : "");
const who = (a: MailAddress[] | undefined) => (a ?? []).map((x) => x.name || x.email).join(", ");

export default function MailApp() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const account = useQuery({
    queryKey: ["mail", "account"],
    queryFn: () => mailApi.account(),
    retry: (n, e) => !(e instanceof MailClientError && e.status >= 400 && e.status < 500) && n < 2,
  });
  const provision = useMutation({
    mutationFn: () => mailApi.provision(),
    onSuccess: (a) => {
      qc.setQueryData(["mail", "account"], a);
      toast.success(fmt(t("mail_created"), { address: a.address }));
    },
    onError: (e) => toast.error(t(errKey(e))),
  });

  if (account.isLoading)
    return <Loader2 className="mx-auto mt-16 h-6 w-6 animate-spin text-muted-foreground" />;

  if (account.error) {
    const key = errKey(account.error);
    const canCreate = key === "mail_err_no_account";
    return (
      <div className="container mx-auto max-w-xl px-4 py-10">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary" aria-hidden="true" />
              {canCreate ? t("mail_welcome_title") : t("mail_unavailable")}
            </CardTitle>
            <CardDescription>{canCreate ? t("mail_welcome_desc") : t(key)}</CardDescription>
          </CardHeader>
          {canCreate && (
            <CardContent>
              <Button onClick={() => provision.mutate()} disabled={provision.isPending}>
                {provision.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("mail_create")}
              </Button>
            </CardContent>
          )}
        </Card>
      </div>
    );
  }

  return <Webmail address={account.data!.address} />;
}

function Webmail({ address }: { address: string }) {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const domain = address.split("@")[1];
  const [mailboxId, setMailboxId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [compose, setCompose] = useState<ComposeDraft | null>(null);
  const [signatureOpen, setSignatureOpen] = useState(false);

  const account = useQuery({ queryKey: ["mail", "account"], queryFn: () => mailApi.account() });
  const mailboxes = useQuery({
    queryKey: ["mail", "mailboxes"],
    queryFn: () => mailApi.mailboxes(),
  });
  const boxes = mailboxes.data ?? [];
  const current = boxes.find((b) => b.id === mailboxId) ?? boxes.find((b) => b.role === "inbox");

  const threads = useInfiniteQuery({
    queryKey: ["mail", "threads", current?.id, query],
    enabled: !!current,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => mailApi.threads(current!.id, query, pageParam, 30),
    getNextPageParam: (last) =>
      last.position + last.items.length < last.total
        ? last.position + last.items.length
        : undefined,
  });
  const items = useMemo(() => threads.data?.pages.flatMap((p) => p.items) ?? [], [threads.data]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["mail", "mailboxes"] });
    qc.invalidateQueries({ queryKey: ["mail", "threads"] });
    qc.invalidateQueries({ queryKey: ["mail", "thread"] });
    qc.invalidateQueries({ queryKey: ["mail", "account"] });
  };

  const openMailbox = (b: Mailbox) => {
    setMailboxId(b.id);
    setThreadId(null);
    setSearch("");
    setQuery("");
  };

  const quota = account.data?.quota;
  const used =
    quota && quota.limit ? Math.min(100, Math.round((quota.used / quota.limit) * 100)) : 0;
  const size = useFileSize();

  const sidebar = (
    <aside className="space-y-4" aria-label={t("mail_folders")}>
      <Button className="w-full" onClick={() => setCompose({ ...EMPTY_DRAFT })}>
        <PenSquare className="h-4 w-4" /> {t("mail_compose")}
      </Button>
      <nav>
        <ul className="space-y-0.5">
          {boxes.map((b) => {
            const Icon = b.role ? ROLE_ICON[b.role] : Folder;
            const active = current?.id === b.id;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => openMailbox(b)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm ${active ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted"}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="flex-1 truncate text-start">
                    {b.role ? t(ROLE_LABEL[b.role]) : b.name}
                  </span>
                  {b.unread > 0 && b.role !== "sent" && b.role !== "trash" && (
                    <Badge variant="secondary" className="px-1.5 text-xs">
                      {b.unread}
                    </Badge>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      {quota && (
        <div className="space-y-1 px-1 text-xs text-muted-foreground">
          <Progress
            value={used}
            aria-label={t("mail_quota")}
            className={used >= 95 ? "[&>div]:bg-destructive" : ""}
          />
          <p>{fmt(t("mail_quota_used"), { used: size(quota.used), limit: size(quota.limit) })}</p>
          {used >= 80 && <p className="text-destructive">{t("mail_quota_warning")}</p>}
        </div>
      )}
      <div className="space-y-1 px-1 text-xs text-muted-foreground">
        <p className="truncate" dir="ltr">
          {address}
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="h-auto px-0"
          onClick={() => setSignatureOpen(true)}
        >
          <Signature className="h-3.5 w-3.5" /> {t("mail_signature")}
        </Button>
      </div>
    </aside>
  );

  const list = (
    <section className="min-w-0 space-y-2" aria-label={t("mail_conversations")}>
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(search.trim());
          setThreadId(null);
        }}
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("mail_search_ph")}
            aria-label={t("mail_search")}
            className="ps-8"
          />
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t("mail_search_help_title")}
            >
              <HelpCircle className="h-4 w-4" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-80 text-sm">
            <p className="mb-2 font-semibold">{t("mail_search_help_title")}</p>
            <p className="whitespace-pre-line text-muted-foreground">{t("mail_search_help")}</p>
          </PopoverContent>
        </Popover>
      </form>
      {query && (
        <p className="text-xs text-muted-foreground">
          {fmt(t("mail_results_for"), { q: query })}{" "}
          <button type="button" className="underline" onClick={() => (setQuery(""), setSearch(""))}>
            {t("mail_clear_search")}
          </button>
        </p>
      )}
      <div className="divide-y rounded-md border">
        {threads.isLoading ? (
          <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin text-muted-foreground" />
        ) : threads.error ? (
          <p className="p-4 text-sm text-destructive">{t(errKey(threads.error))}</p>
        ) : !items.length ? (
          <p className="p-6 text-center text-sm text-muted-foreground">{t("mail_empty")}</p>
        ) : (
          items.map((th) => (
            <ThreadRow
              key={th.threadId}
              th={th}
              active={th.threadId === threadId}
              sentBox={current?.role === "sent"}
              onOpen={() => setThreadId(th.threadId)}
            />
          ))
        )}
      </div>
      {threads.hasNextPage && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => threads.fetchNextPage()}
          disabled={threads.isFetchingNextPage}
        >
          {threads.isFetchingNextPage && <Loader2 className="h-4 w-4 animate-spin" />}
          {t("mail_load_more")}
        </Button>
      )}
      {current && !threads.isLoading && (
        <p className="text-xs text-muted-foreground">
          {fmt(t("mail_count"), { n: threads.data?.pages[0]?.total ?? 0 })}
        </p>
      )}
    </section>
  );

  return (
    <div className="container mx-auto max-w-7xl px-4 py-4">
      <h1 className="sr-only">{t("nav_mail")}</h1>
      <div className="grid gap-4 md:grid-cols-[14rem_minmax(0,22rem)_minmax(0,1fr)]">
        <div className={threadId ? "hidden md:block" : ""}>{sidebar}</div>
        <div className={threadId ? "hidden md:block" : ""}>{list}</div>
        <div className={threadId ? "" : "hidden md:block"}>
          {threadId ? (
            <ThreadView
              threadId={threadId}
              address={address}
              domain={domain}
              mailboxRole={current?.role ?? null}
              onBack={() => setThreadId(null)}
              onChanged={refresh}
              onClosed={() => setThreadId(null)}
              onCompose={setCompose}
            />
          ) : (
            <div className="hidden h-64 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground md:flex">
              {t("mail_pick")}
            </div>
          )}
        </div>
      </div>
      <Compose
        open={!!compose}
        initial={compose ?? EMPTY_DRAFT}
        domain={domain}
        onClose={() => setCompose(null)}
        onSent={refresh}
      />
      <SignatureDialog
        open={signatureOpen}
        current={account.data?.signature ?? ""}
        suggestion={account.data?.displayName ?? ""}
        onClose={() => setSignatureOpen(false)}
      />
    </div>
  );
}

function ThreadRow({
  th,
  active,
  sentBox,
  onOpen,
}: {
  th: ThreadSummary;
  active: boolean;
  sentBox: boolean;
  onOpen: () => void;
}) {
  const { t, lang } = useI18n();
  const sameDay = new Date(th.receivedAt).toDateString() === new Date().toDateString();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={active ? "true" : undefined}
      className={`block w-full px-3 py-2.5 text-start ${active ? "bg-primary/5" : "hover:bg-muted/60"}`}
    >
      <div className="flex items-baseline gap-2">
        <span className={`min-w-0 flex-1 truncate text-sm ${th.unread ? "font-semibold" : ""}`}>
          {sentBox ? t("mail_to_short") + " " : ""}
          <bdi>{who(th.from) || t("mail_unknown_sender")}</bdi>
          {th.count > 1 && <span className="ms-1 text-xs text-muted-foreground">({th.count})</span>}
        </span>
        {th.flagged && (
          <Star className="h-3.5 w-3.5 fill-gold text-gold" aria-label={t("mail_starred")} />
        )}
        {th.hasAttachment && (
          <Paperclip
            className="h-3.5 w-3.5 text-muted-foreground"
            aria-label={t("mail_has_attachment")}
          />
        )}
        <span className="shrink-0 text-xs text-muted-foreground">
          {sameDay ? formatTime(th.receivedAt, lang) : formatDate(th.receivedAt, lang)}
        </span>
      </div>
      <p className={`truncate text-sm ${th.unread ? "font-medium" : ""}`}>
        {th.subject || t("mail_no_subject")}
      </p>
      <p className="truncate text-xs text-muted-foreground">{th.preview}</p>
    </button>
  );
}

function ThreadView({
  threadId,
  address,
  domain,
  mailboxRole,
  onBack,
  onChanged,
  onClosed,
  onCompose,
}: {
  threadId: string;
  address: string;
  domain: string;
  mailboxRole: MailboxRole | null;
  onBack: () => void;
  onChanged: () => void;
  onClosed: () => void;
  onCompose: (d: ComposeDraft) => void;
}) {
  const { t, lang } = useI18n();
  const size = useFileSize();
  const thread = useQuery({
    queryKey: ["mail", "thread", threadId],
    queryFn: () => mailApi.thread(threadId),
  });
  const messages = thread.data?.messages ?? [];
  const last = messages[messages.length - 1];

  // Opening a conversation marks it read.
  useEffect(() => {
    const unread = messages.filter((m) => m.unread);
    if (!unread.length) return;
    Promise.all(unread.map((m) => mailApi.update(m.id, { unread: false })))
      .then(onChanged)
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data]);

  const act = async (fn: () => Promise<unknown>, done?: string, close = false) => {
    try {
      await fn();
      if (done) toast.success(t(done));
      onChanged();
      if (close) onClosed();
    } catch (e) {
      toast.error(t(errKey(e)));
    }
  };

  const reply = (m: Message, all: boolean) => {
    // Reply to all: everyone on the message but me and the sender.
    const others = all
      ? [...m.to, ...m.cc]
          .map((a) => a.email.toLowerCase())
          .filter((e) => e !== address && !m.from.some((f) => f.email.toLowerCase() === e))
      : [];
    const header = fmt(t("mail_quote_header"), {
      date: formatDateTime(m.receivedAt, lang),
      name: who(m.from),
    });
    onCompose({
      to: m.from.map((a) => a.email).join(", "),
      cc: [...new Set(others)].join(", "),
      subject: replySubject(m.subject, t("mail_re")),
      text: `\n\n${header}\n${quoteText(bodyText(m))}`,
      inReplyTo: m.id,
      attachments: [],
    });
  };

  const forward = (m: Message) =>
    onCompose({
      to: "",
      cc: "",
      subject: replySubject(m.subject, t("mail_fwd")),
      text: `\n\n${t("mail_forwarded")}\n${t("mail_from")} ${who(m.from)}\n${t("mail_date")} ${formatDateTime(m.receivedAt, lang)}\n${t("mail_subject")} : ${m.subject}\n\n${bodyText(m)}`,
      inReplyTo: null,
      attachments: m.attachments.map((a) => ({
        blobId: a.blobId,
        name: a.name ?? t("mail_attachment"),
        type: a.type,
        size: a.size,
      })),
    });

  if (thread.isLoading)
    return <Loader2 className="mx-auto mt-10 h-5 w-5 animate-spin text-muted-foreground" />;
  if (thread.error || !last)
    return <p className="p-4 text-sm text-destructive">{t(errKey(thread.error))}</p>;

  const toolbar: [LucideIcon, string, () => void][] = [
    [Reply, "mail_reply", () => reply(last, false)],
    [ReplyAll, "mail_reply_all", () => reply(last, true)],
    [Forward, "mail_forward", () => forward(last)],
    [
      Star,
      last.flagged ? "mail_unstar" : "mail_star",
      () => act(() => mailApi.update(last.id, { flagged: !last.flagged })),
    ],
    [
      MailOpen,
      "mail_mark_unread",
      () =>
        act(
          () => Promise.all(messages.map((m) => mailApi.update(m.id, { unread: true }))),
          undefined,
          true,
        ),
    ],
    ...(mailboxRole !== "archive"
      ? [
          [
            Archive,
            "mail_archive",
            () =>
              act(
                () => Promise.all(messages.map((m) => mailApi.update(m.id, { moveTo: "archive" }))),
                "mail_archived",
                true,
              ),
          ] as [LucideIcon, string, () => void],
        ]
      : []),
    ...(mailboxRole === "junk"
      ? [
          [
            Inbox,
            "mail_not_spam",
            () =>
              act(
                () => Promise.all(messages.map((m) => mailApi.update(m.id, { moveTo: "inbox" }))),
                "mail_moved",
                true,
              ),
          ] as [LucideIcon, string, () => void],
        ]
      : [
          [
            ShieldAlert,
            "mail_spam",
            () =>
              act(
                () => Promise.all(messages.map((m) => mailApi.update(m.id, { moveTo: "junk" }))),
                "mail_moved",
                true,
              ),
          ] as [LucideIcon, string, () => void],
        ]),
    [
      Trash2,
      mailboxRole === "trash" ? "mail_delete_forever" : "mail_delete",
      () => {
        if (mailboxRole === "trash" && !confirm(t("mail_delete_forever_confirm"))) return;
        act(() => Promise.all(messages.map((m) => mailApi.remove(m.id))), "mail_deleted", true);
      },
    ],
  ];

  return (
    <article className="space-y-3" aria-label={last.subject || t("mail_no_subject")}>
      <div className="flex flex-wrap items-center gap-1 border-b pb-2">
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={onBack}
          aria-label={t("mail_back")}
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        </Button>
        {toolbar.map(([Icon, label, onClick]) => (
          <Button
            key={label}
            variant="ghost"
            size="icon"
            onClick={onClick}
            aria-label={t(label)}
            title={t(label)}
          >
            <Icon className={`h-4 w-4 ${label === "mail_unstar" ? "fill-gold text-gold" : ""}`} />
          </Button>
        ))}
      </div>
      <h2 className="text-lg font-semibold">{last.subject || t("mail_no_subject")}</h2>
      {messages.map((m) => {
        const external = m.from.some((a) => !a.email.toLowerCase().endsWith(`@${domain}`));
        return (
          <div key={m.id} className="space-y-2 rounded-md border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <div className="min-w-0">
                <bdi className="font-medium">{who(m.from)}</bdi>{" "}
                <span className="text-xs text-muted-foreground" dir="ltr">
                  &lt;{m.from[0]?.email}&gt;
                </span>
                <p className="text-xs text-muted-foreground">
                  {t("mail_to")} {who(m.to)}
                  {m.cc.length > 0 && ` · ${t("mail_cc")} ${who(m.cc)}`}
                </p>
              </div>
              <span className="text-xs text-muted-foreground">
                {formatDateTime(m.receivedAt, lang)}
              </span>
            </div>
            {external && (
              <div
                role="note"
                className="flex items-center gap-2 rounded-md bg-warning/10 px-3 py-1.5 text-xs text-warning-ink"
              >
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {t("mail_external_sender")}
              </div>
            )}
            <MessageBody message={m} />
            {m.attachments.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1">
                {m.attachments.map((a) => (
                  <li key={a.blobId}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        mailApi
                          .download(a.blobId, a.name ?? t("mail_attachment"), a.type)
                          .catch((e) => toast.error(t(errKey(e))))
                      }
                    >
                      <FileIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <bdi className="max-w-48 truncate">{a.name ?? t("mail_attachment")}</bdi>
                      <span className="text-muted-foreground">{size(a.size)}</span>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => reply(last, false)}>
          <Reply className="h-4 w-4" /> {t("mail_reply")}
        </Button>
        <Button variant="outline" onClick={() => forward(last)}>
          <Forward className="h-4 w-4" /> {t("mail_forward")}
        </Button>
      </div>
    </article>
  );
}

function SignatureDialog({
  open,
  current,
  suggestion,
  onClose,
}: {
  open: boolean;
  current: string;
  suggestion: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setValue(current || suggestion);
  }, [open, current, suggestion]);
  const save = async () => {
    setBusy(true);
    try {
      qc.setQueryData(["mail", "account"], await mailApi.setSignature(value));
      toast.success(t("saved"));
      onClose();
    } catch (e) {
      toast.error(t(errKey(e)));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("mail_signature")}</DialogTitle>
          <DialogDescription>{t("mail_signature_desc")}</DialogDescription>
        </DialogHeader>
        <Label htmlFor="mail-signature" className="sr-only">
          {t("mail_signature")}
        </Label>
        <Textarea
          id="mail-signature"
          rows={5}
          maxLength={2000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
