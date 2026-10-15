import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Check, Copy, FileText, Link2, Loader2, Printer, Share2, ShieldCheck } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RecordView } from "@/components/record/RecordView";
import {
  createRecordLink,
  getMyRecord,
  listMyRecordLinks,
  revokeRecordLink,
} from "@/lib/patient-record.functions";
import {
  RECORD_LINK_DEFAULT_DAYS,
  RECORD_SECTIONS,
  type RecordSection,
} from "@/lib/patient-record";
import { SECTION_TITLE, recordHtml } from "@/lib/record-print";
import { printDocument } from "@/lib/print-document";

// "Mon dossier médical" (demande du porteur du projet, 16 oct. 2026): the
// patient reads their whole record, prints it as an organised document
// ("Save as PDF" in the print dialog) and shares it with anyone through a
// link and a code they can revoke.
export const Route = createFileRoute("/_authenticated/patient/record")({
  component: MyRecordPage,
});

const DAYS = [1, 7, 30, 90];

const STATE_LABEL: Record<string, string> = {
  active: "rec_link_active",
  expired: "rec_link_expired",
  revoked: "rec_link_revoked",
  locked: "rec_link_locked",
};

function MyRecordPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const fetchRecord = useServerFn(getMyRecord);
  const fetchLinks = useServerFn(listMyRecordLinks);
  const create = useServerFn(createRecordLink);
  const revoke = useServerFn(revokeRecordLink);

  const { data, isLoading } = useQuery({ queryKey: ["my-record"], queryFn: () => fetchRecord() });
  const { data: links } = useQuery({ queryKey: ["my-record-links"], queryFn: () => fetchLinks() });
  const record = data?.record ?? null;

  const [shareOpen, setShareOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState(String(RECORD_LINK_DEFAULT_DAYS));
  const [sections, setSections] = useState<RecordSection[]>([...RECORD_SECTIONS]);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<{ url: string; pin: string; expiresAt: string } | null>(
    null,
  );
  const [copied, setCopied] = useState<string | null>(null);

  const print = () => record && printDocument(recordHtml(record, t, lang));

  const submit = async () => {
    if (!sections.length) return toast.error(t("rec_share_pick_one"));
    setCreating(true);
    try {
      const r = await create({ data: { label: label || null, sections, days: Number(days) } });
      setCreated({
        url: `${window.location.origin}/dossier/${r.token}`,
        pin: r.pin,
        expiresAt: r.expiresAt,
      });
      qc.invalidateQueries({ queryKey: ["my-record-links"] });
    } catch (e) {
      const msg = (e as Error).message;
      toast.error(msg.startsWith("rec_") ? t(msg) : t("error"));
    } finally {
      setCreating(false);
    }
  };

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };

  const closeShare = (open: boolean) => {
    setShareOpen(open);
    if (!open) {
      setCreated(null);
      setLabel("");
      setSections([...RECORD_SECTIONS]);
      setDays(String(RECORD_LINK_DEFAULT_DAYS));
    }
  };

  const onRevoke = async (id: string) => {
    if (!confirm(t("rec_revoke_confirm"))) return;
    try {
      await revoke({ data: { id } });
      toast.success(t("rec_link_revoked"));
      qc.invalidateQueries({ queryKey: ["my-record-links"] });
    } catch {
      toast.error(t("error"));
    }
  };

  return (
    <div className="container mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <FileText className="h-6 w-6 text-primary" aria-hidden="true" />
            {t("rec_title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("rec_page_desc")}</p>
        </div>
        {record && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={print}>
              <Printer className="h-4 w-4" /> {t("rec_print")}
            </Button>
            <Button onClick={() => setShareOpen(true)}>
              <Share2 className="h-4 w-4" /> {t("rec_share")}
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />
      ) : !record ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            {t("rec_err_no_record")}
          </CardContent>
        </Card>
      ) : (
        <>
          {!!links?.links.length && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
                  {t("rec_links_title")}
                </CardTitle>
                <CardDescription>{t("rec_links_desc")}</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {links.links.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                      <span className="font-medium">{l.label || t("rec_link_unnamed")}</span>
                      <Badge variant={l.state === "active" ? "default" : "secondary"}>
                        {t(STATE_LABEL[l.state])}
                      </Badge>
                      <span className="text-muted-foreground">
                        {fmt(t("rec_link_until"), { date: formatDate(l.expires_at, lang) })} ·{" "}
                        {fmt(t("rec_link_views"), { n: l.view_count })}
                        {l.last_viewed_at &&
                          ` · ${fmt(t("rec_link_last_view"), { date: formatDateTime(l.last_viewed_at, lang) })}`}
                      </span>
                      {l.state === "active" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="ms-auto text-destructive"
                          onClick={() => onRevoke(l.id)}
                        >
                          {t("rec_revoke")}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          <RecordView record={record} />
        </>
      )}

      <Dialog open={shareOpen} onOpenChange={closeShare}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("rec_share")}</DialogTitle>
            <DialogDescription>{t("rec_share_desc")}</DialogDescription>
          </DialogHeader>
          {created ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-md bg-muted p-3 text-sm">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                {t("rec_share_once")}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-url">{t("rec_share_link")}</Label>
                <div className="flex gap-2">
                  <Input id="rec-url" readOnly value={created.url} dir="ltr" />
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t("rec_copy")}
                    onClick={() => copy(created.url, "url")}
                  >
                    {copied === "url" ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rec-pin">{t("rec_share_code")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="rec-pin"
                    readOnly
                    value={created.pin}
                    dir="ltr"
                    className="font-mono text-lg tracking-widest"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={t("rec_copy")}
                    onClick={() => copy(created.pin, "pin")}
                  >
                    {copied === "pin" ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
              <p className="text-sm text-muted-foreground">
                {fmt(t("rec_link_until"), { date: formatDate(created.expiresAt, lang) })}
              </p>
              <DialogFooter>
                <Button onClick={() => closeShare(false)}>{t("common_close")}</Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="rec-label">{t("rec_share_label")}</Label>
                <Input
                  id="rec-label"
                  maxLength={120}
                  value={label}
                  placeholder={t("rec_share_label_ph")}
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{t("rec_share_sections")}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {RECORD_SECTIONS.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={sections.includes(s)}
                        onCheckedChange={(v) =>
                          setSections((cur) =>
                            v
                              ? RECORD_SECTIONS.filter((x) => x === s || cur.includes(x))
                              : cur.filter((x) => x !== s),
                          )
                        }
                      />
                      {t(SECTION_TITLE[s])}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{t("rec_share_identity")}</p>
              </fieldset>
              <div className="space-y-1.5">
                <Label htmlFor="rec-days">{t("rec_share_validity")}</Label>
                <Select value={days} onValueChange={setDays}>
                  <SelectTrigger id="rec-days">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DAYS.map((d) => (
                      <SelectItem key={d} value={String(d)}>
                        {fmt(t(d === 1 ? "rec_days_one" : d <= 10 ? "rec_days_few" : "rec_days"), {
                          n: d,
                        })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => closeShare(false)}>
                  {t("cancel")}
                </Button>
                <Button onClick={submit} disabled={creating}>
                  {creating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Share2 className="h-4 w-4" />
                  )}
                  {t("rec_share_create")}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
