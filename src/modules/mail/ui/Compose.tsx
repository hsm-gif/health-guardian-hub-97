import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Paperclip, Save, Send, X } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MAX_ATTACHMENT_BYTES, type OutgoingMessage } from "../contract/types";
import { MailClientError, mailApi } from "../client";
import { splitAddresses } from "./mail-html";
import { useFileSize } from "./file-size";
import { EMPTY_DRAFT, type ComposeDraft } from "./draft";

/** Seconds during which a sent message can still be cancelled (PLAN-V2 B.4). */
const UNDO_SECONDS = 5;

export function Compose({
  open,
  initial,
  domain,
  onClose,
  onSent,
}: {
  open: boolean;
  initial: ComposeDraft;
  /** The account's domain: other recipients are external. */
  domain: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { t } = useI18n();
  const kb = useFileSize();
  const [d, setD] = useState<ComposeDraft>(initial);
  const [bcc, setBcc] = useState("");
  const [showBcc, setShowBcc] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setD(initial);
      setBcc("");
      setShowBcc(false);
    }
  }, [open, initial]);

  const to = splitAddresses(d.to);
  const cc = splitAddresses(d.cc);
  const bccList = splitAddresses(bcc);
  const invalid = [...to.invalid, ...cc.invalid, ...bccList.invalid];
  const all = [...to.valid, ...cc.valid, ...bccList.valid];
  const external = all.filter((a) => !a.endsWith(`@${domain}`));

  const set =
    (k: keyof ComposeDraft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setD((x) => ({ ...x, [k]: e.target.value }));

  const attach = async (files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(fmt(t("mail_attachment_too_large"), { name: file.name }));
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const blob = await mailApi.upload(file);
        setD((x) => ({ ...x, attachments: [...x.attachments, blob] }));
      } catch (e) {
        toast.error(t(e instanceof MailClientError ? e.key : "mail_err_server"));
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileInput.current) fileInput.current.value = "";
  };

  const payload = (draft: boolean): OutgoingMessage => ({
    to: to.valid,
    cc: cc.valid,
    bcc: bccList.valid,
    subject: d.subject.trim(),
    text: d.text,
    inReplyTo: d.inReplyTo,
    attachments: d.attachments.map(({ blobId, name, type }) => ({ blobId, name, type })),
    draft,
  });

  const saveDraft = async () => {
    setBusy(true);
    try {
      await mailApi.send(payload(true));
      toast.success(t("mail_draft_saved"));
      onSent();
      onClose();
    } catch (e) {
      toast.error(t(e instanceof MailClientError ? e.key : "mail_err_server"));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (invalid.length)
      return toast.error(fmt(t("mail_invalid_addresses"), { list: invalid.join(", ") }));
    if (!all.length) return toast.error(t("mail_err_recipients"));
    const out = payload(false);
    onClose();
    // Undo send: the message leaves only after a few seconds.
    let cancelled = false;
    const id = toast(t("mail_sending"), {
      duration: UNDO_SECONDS * 1000,
      action: {
        label: t("mail_undo"),
        onClick: () => {
          cancelled = true;
          toast.info(t("mail_send_cancelled"));
        },
      },
    });
    setTimeout(async () => {
      if (cancelled) return;
      try {
        await mailApi.send(out);
        toast.success(t("mail_sent"), { id });
        onSent();
      } catch (e) {
        toast.error(t(e instanceof MailClientError ? e.key : "mail_err_server"), { id });
      }
    }, UNDO_SECONDS * 1000);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{d.inReplyTo ? t("mail_reply") : t("mail_compose")}</DialogTitle>
          <DialogDescription className="sr-only">{t("mail_compose_desc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[4rem_1fr] items-center gap-2">
            <Label htmlFor="mail-to">{t("mail_to")}</Label>
            <div className="flex gap-2">
              <Input
                id="mail-to"
                dir="ltr"
                value={d.to}
                onChange={set("to")}
                autoComplete="email"
              />
              {!showBcc && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowBcc(true)}>
                  {t("mail_bcc")}
                </Button>
              )}
            </div>
            <Label htmlFor="mail-cc">{t("mail_cc")}</Label>
            <Input id="mail-cc" dir="ltr" value={d.cc} onChange={set("cc")} />
            {showBcc && (
              <>
                <Label htmlFor="mail-bcc">{t("mail_bcc")}</Label>
                <Input
                  id="mail-bcc"
                  dir="ltr"
                  value={bcc}
                  onChange={(e) => setBcc(e.target.value)}
                />
              </>
            )}
            <Label htmlFor="mail-subject">{t("mail_subject")}</Label>
            <Input
              id="mail-subject"
              dir="auto"
              maxLength={500}
              value={d.subject}
              onChange={set("subject")}
            />
          </div>
          {external.length > 0 && (
            <div
              role="note"
              className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning-ink"
                aria-hidden="true"
              />
              <p>{fmt(t("mail_external_warning"), { list: external.join(", ") })}</p>
            </div>
          )}
          <Label htmlFor="mail-body" className="sr-only">
            {t("mail_body")}
          </Label>
          <Textarea id="mail-body" dir="auto" rows={12} value={d.text} onChange={set("text")} />
          <p className="text-xs text-muted-foreground">{t("mail_signature_added")}</p>
          {(d.attachments.length > 0 || uploading > 0) && (
            <ul className="flex flex-wrap gap-2">
              {d.attachments.map((a, i) => (
                <li
                  key={a.blobId + i}
                  className="flex items-center gap-1 rounded border px-2 py-1 text-xs"
                >
                  <Paperclip className="h-3 w-3" aria-hidden="true" />
                  <bdi>{a.name}</bdi> <span className="text-muted-foreground">({kb(a.size)})</span>
                  <button
                    type="button"
                    aria-label={fmt(t("mail_remove_attachment"), { name: a.name })}
                    onClick={() =>
                      setD((x) => ({ ...x, attachments: x.attachments.filter((_, j) => j !== i) }))
                    }
                  >
                    <X className="h-3 w-3" />
                  </button>
                </li>
              ))}
              {uploading > 0 && (
                <li className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" /> {t("mail_uploading")}
                </li>
              )}
            </ul>
          )}
        </div>
        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div>
            <input
              ref={fileInput}
              id="mail-files"
              type="file"
              multiple
              className="sr-only"
              aria-label={t("mail_attach")}
              tabIndex={-1}
              onChange={(e) => attach(e.target.files)}
            />
            <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
              <Paperclip className="h-4 w-4" /> {t("mail_attach")}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={saveDraft}
              disabled={busy || uploading > 0}
            >
              <Save className="h-4 w-4" /> {t("mail_save_draft")}
            </Button>
            <Button type="button" onClick={submit} disabled={busy || uploading > 0}>
              <Send className="h-4 w-4 rtl:-scale-x-100" /> {t("mail_send")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
