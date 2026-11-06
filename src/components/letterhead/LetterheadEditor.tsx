import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus, Loader2, Printer, Save, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ACCENTS,
  LETTERHEAD_LIMITS,
  cleanLetterhead,
  letterheadFromRow,
  type Letterhead,
  type LetterheadAccent,
  type LetterheadKind,
  type LogoPosition,
} from "@/lib/letterhead";
import { letterheadSample } from "@/lib/branded-documents";
import { printDocument } from "@/lib/print-document";

// Letterhead editor (demande du porteur du projet, 16 oct. 2026): the
// organisation designs the header, footer, logo and details of its printed
// documents; the preview is the very document that prints.

export type LetterheadTarget = { clinicId: string } | { userId: string };

type Form = Required<{ [K in keyof Letterhead]: NonNullable<Letterhead[K]> }>;

const EMPTY: Form = {
  org_name: "",
  subtitle: "",
  logo_url: "",
  logo_position: "start",
  address: "",
  phone: "",
  email: "",
  website: "",
  registration: "",
  header_text: "",
  footer_text: "",
  accent: "ink",
};

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX_BYTES = 1024 * 1024;

const ACCENT_LABEL: Record<LetterheadAccent, string> = {
  ink: "lh_accent_ink",
  lapis: "lh_accent_lapis",
  emerald: "lh_accent_emerald",
  terracotta: "lh_accent_terracotta",
};

function toForm(row: Partial<Letterhead> | null | undefined, defaults: Letterhead): Form {
  const src = {
    ...defaults,
    ...Object.fromEntries(Object.entries(row ?? {}).filter(([, v]) => v != null)),
  };
  const out = { ...EMPTY };
  for (const k of Object.keys(EMPTY) as (keyof Form)[]) {
    const v = src[k as keyof Letterhead];
    if (v != null) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

export function LetterheadEditor({
  kind,
  target,
  defaults,
}: {
  kind: LetterheadKind;
  target: LetterheadTarget;
  /** Prefill when nothing is saved yet (clinic or pharmacy details). */
  defaults: Letterhead;
}) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState<Form>(EMPTY);
  // The preview frame renders once the saved values (or the defaults) are in
  // the form: a first render with an empty form left a stale preview.
  const [initialized, setInitialized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const key = ["letterhead", kind, "clinicId" in target ? target.clinicId : target.userId];
  const { data: row, isLoading } = useQuery({
    queryKey: key,
    queryFn: async () => {
      let q = supabase.from("document_letterheads").select("*").eq("kind", kind);
      q =
        "clinicId" in target ? q.eq("clinic_id", target.clinicId) : q.eq("user_id", target.userId);
      const { data, error } = await q.maybeSingle();
      if (error) throw new Error(error.message);
      return letterheadFromRow(data);
    },
  });

  useEffect(() => {
    if (isLoading) return;
    setForm(toForm(row, defaults));
    setInitialized(true);
    // defaults change identity on each render of the parent; the saved row drives the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row, isLoading]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const clean = useMemo(() => cleanLetterhead<Letterhead>(form), [form]);
  const preview = useMemo(() => letterheadSample(kind, clean, t, lang), [kind, clean, t, lang]);

  const uploadLogo = async (file: File | undefined) => {
    if (!file || !user) return;
    if (!LOGO_TYPES.includes(file.type)) return toast.error(t("lh_logo_type"));
    if (file.size > LOGO_MAX_BYTES) return toast.error(t("lh_logo_size"));
    setUploading(true);
    const ext = file.type.split("/")[1];
    // clinic-media is public and each account writes under its own folder.
    const path = `${user.id}/letterheads/${kind}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("clinic-media")
      .upload(path, file, { contentType: file.type });
    setUploading(false);
    if (error) return toast.error(error.message);
    const { data } = supabase.storage.from("clinic-media").getPublicUrl(path);
    setForm((f) => ({ ...f, logo_url: data.publicUrl }));
  };

  const save = async () => {
    setSaving(true);
    const owner: { clinic_id: string | null; user_id: string | null } =
      "clinicId" in target
        ? { clinic_id: target.clinicId, user_id: null }
        : { user_id: target.userId, clinic_id: null };
    const payload = {
      ...clean,
      logo_position: form.logo_position,
      accent: form.accent,
      kind,
      ...owner,
    };
    const { error } = await supabase
      .from("document_letterheads")
      .upsert(payload, { onConflict: "clinicId" in target ? "clinic_id,kind" : "user_id,kind" });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["letterhead-for"] });
  };

  if (isLoading || !initialized) return <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />;

  const field = (k: keyof typeof LETTERHEAD_LIMITS, label: string, multiline = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`lh-${kind}-${k}`}>{t(label)}</Label>
      {multiline ? (
        <Textarea
          id={`lh-${kind}-${k}`}
          rows={3}
          maxLength={LETTERHEAD_LIMITS[k]}
          value={form[k]}
          onChange={set(k)}
        />
      ) : (
        <Input
          id={`lh-${kind}-${k}`}
          maxLength={LETTERHEAD_LIMITS[k]}
          value={form[k]}
          onChange={set(k)}
        />
      )}
    </div>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("lh_identity")}</CardTitle>
            <CardDescription>{t("lh_identity_hint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex h-20 w-28 items-center justify-center rounded border bg-white">
                {form.logo_url ? (
                  <img
                    src={form.logo_url}
                    alt={t("lh_logo")}
                    className="max-h-16 max-w-24 object-contain"
                  />
                ) : (
                  <ImagePlus className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
                )}
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium">{t("lh_logo")}</p>
                {/* The browser's own file button is not translated: a labelled button instead. */}
                <input
                  id={`lh-${kind}-logo`}
                  type="file"
                  accept={LOGO_TYPES.join(",")}
                  disabled={uploading}
                  className="peer sr-only"
                  onChange={(e) => uploadLogo(e.target.files?.[0])}
                />
                <Label
                  htmlFor={`lh-${kind}-logo`}
                  className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm hover:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  )}
                  {t(form.logo_url ? "lh_logo_change" : "lh_logo_choose")}
                </Label>
                <p className="text-xs text-muted-foreground">{t("lh_logo_hint")}</p>
                {form.logo_url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setForm((f) => ({ ...f, logo_url: "" }))}
                  >
                    <Trash2 className="h-4 w-4" /> {t("lh_logo_remove")}
                  </Button>
                )}
              </div>
            </div>
            {field("org_name", "lh_org_name")}
            {field("subtitle", "lh_subtitle")}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`lh-${kind}-pos`}>{t("lh_logo_position")}</Label>
                <Select
                  value={form.logo_position}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, logo_position: v as LogoPosition }))
                  }
                >
                  <SelectTrigger id={`lh-${kind}-pos`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="start">{t("lh_pos_start")}</SelectItem>
                    <SelectItem value="center">{t("lh_pos_center")}</SelectItem>
                    <SelectItem value="end">{t("lh_pos_end")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <fieldset className="space-y-1.5">
                <legend className="text-sm font-medium">{t("lh_accent")}</legend>
                <div className="flex flex-wrap gap-2 pt-1">
                  {(Object.keys(ACCENTS) as LetterheadAccent[]).map((a) => (
                    <label
                      key={a}
                      className="flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-xs has-[:checked]:border-primary has-[:checked]:ring-2 has-[:checked]:ring-primary/30"
                    >
                      <input
                        type="radio"
                        name={`lh-${kind}-accent`}
                        value={a}
                        checked={form.accent === a}
                        onChange={() => setForm((f) => ({ ...f, accent: a }))}
                        className="sr-only"
                      />
                      <span
                        className="h-4 w-4 rounded-full"
                        style={{ background: ACCENTS[a] }}
                        aria-hidden="true"
                      />
                      {t(ACCENT_LABEL[a])}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("lh_contact")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {field("address", "lh_address", true)}
            <div className="grid gap-4 sm:grid-cols-2">
              {field("phone", "lh_phone")}
              {field("email", "lh_email")}
              {field("website", "lh_website")}
              {field("registration", "lh_registration")}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("lh_texts")}</CardTitle>
            <CardDescription>{t("lh_texts_hint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {field("header_text", "lh_header_text", true)}
            {field("footer_text", "lh_footer_text", true)}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={saving || uploading} className="flex-1">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {t("save")}
          </Button>
          <Button variant="outline" onClick={() => printDocument(preview)}>
            <Printer className="h-4 w-4" /> {t("lh_print_test")}
          </Button>
        </div>
      </div>

      <div className="lg:sticky lg:top-20 lg:self-start">
        <p className="mb-2 text-sm font-semibold text-muted-foreground">{t("preview")}</p>
        <div className="rounded-lg bg-muted/50 p-3">
          <iframe
            title={t("preview")}
            srcDoc={preview}
            sandbox=""
            className="h-[640px] w-full rounded bg-white shadow-xl"
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t("lh_preview_hint")}</p>
      </div>
    </div>
  );
}
