import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { MonitorDown, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  adminCreateDesktopRelease,
  adminCreateDesktopUpload,
  adminListDesktopReleases,
  adminUpdateDesktopRelease,
} from "@/lib/desktop-releases.functions";
import {
  canTransition,
  compareVersions,
  isValidVersion,
  type DesktopPlatform,
  type DesktopRelease,
  type DesktopReleaseStatus,
} from "@/lib/desktop-updates";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/desktop-releases")({
  component: DesktopReleasesPage,
});

const STATUS_LABEL: Record<DesktopReleaseStatus, string> = {
  draft: "dr_status_draft",
  beta: "dr_status_beta",
  stable: "dr_status_stable",
  suspended: "dr_status_suspended",
};
const STATUS_VARIANT: Record<
  DesktopReleaseStatus,
  "secondary" | "outline" | "default" | "destructive"
> = {
  draft: "outline",
  beta: "secondary",
  stable: "default",
  suspended: "destructive",
};
const PLATFORM_LABEL: Record<DesktopPlatform, string> = {
  win: "help_platform_win",
  mac: "help_platform_mac",
  linux: "help_platform_linux",
};

/** SHA-512 of a file, base64-encoded like electron-builder's latest.yml. */
async function sha512Base64(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-512", await file.arrayBuffer());
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return btoa(bin);
}

function formatSize(bytes: number, t: (key: string) => string) {
  return fmt(t("dr_size_mb"), { n: (bytes / 1024 / 1024).toFixed(1) });
}

function DesktopReleasesPage() {
  const { t, lang } = useI18n();
  const { isPlatformAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [loading, isPlatformAdmin, navigate]);

  const qc = useQueryClient();
  const listFn = useServerFn(adminListDesktopReleases);
  const updateFn = useServerFn(adminUpdateDesktopRelease);
  const q = useQuery({
    queryKey: ["admin-desktop-releases"],
    queryFn: () => listFn(),
    enabled: isPlatformAdmin,
  });
  const [creating, setCreating] = useState(false);

  const update = useMutation({
    mutationFn: (patch: { id: string; status?: DesktopReleaseStatus; rolloutPercent?: number }) =>
      updateFn({ data: patch }),
    onSuccess: () => {
      toast.success(t("dr_updated"));
      qc.invalidateQueries({ queryKey: ["admin-desktop-releases"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const releases = (q.data?.releases ?? []) as unknown as DesktopRelease[];
  const devices = q.data?.devicesByVersion ?? {};
  const totalDevices = Object.values(devices).reduce((a, b) => a + b, 0);

  const setStatus = (r: DesktopRelease, status: DesktopReleaseStatus) => {
    if (
      status === "suspended" &&
      !confirm(
        fmt(t("dr_confirm_suspend"), { version: r.version, platform: t(PLATFORM_LABEL[r.platform]) }),
      )
    )
      return;
    update.mutate({ id: r.id, status });
  };
  const editRollout = (r: DesktopRelease) => {
    const v = prompt(
      t("dr_rollout_prompt"),
      String(r.rollout_percent),
    );
    const n = Number(v);
    if (v !== null && Number.isInteger(n) && n >= 1 && n <= 100)
      update.mutate({ id: r.id, rolloutPercent: n });
  };

  return (
    <div className="container mx-auto max-w-6xl py-6">
      <PageHeader
        title={t("dr_title")}
        description={t("dr_desc")}
        icon={MonitorDown}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Upload className="me-2 h-4 w-4" aria-hidden="true" />
            {t("dr_publish")}
          </Button>
        }
      />

      {q.isLoading ? (
        <LoadingState rows={4} />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : releases.length === 0 ? (
        <EmptyState
          icon={MonitorDown}
          title={t("dr_none")}
          description={t("dr_none_desc")}
        />
      ) : (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("dr_version")}</TableHead>
                <TableHead>{t("landing_footer_col_platform")}</TableHead>
                <TableHead>{t("dash_status")}</TableHead>
                <TableHead>{t("dr_rollout")}</TableHead>
                <TableHead>{t("dr_mandatory")}</TableHead>
                <TableHead>{t("dr_devices")}</TableHead>
                <TableHead>{t("dr_published_on")}</TableHead>
                <TableHead className="text-end">{t("common_actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {releases.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    <bdi>{r.version}</bdi>
                    <div className="text-xs text-muted-foreground">{formatSize(r.size, t)}</div>
                  </TableCell>
                  <TableCell>{t(PLATFORM_LABEL[r.platform])}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[r.status]}>{t(STATUS_LABEL[r.status])}</Badge>
                  </TableCell>
                  <TableCell>
                    <button
                      type="button"
                      className="underline-offset-2 hover:underline"
                      onClick={() => editRollout(r)}
                    >
                      {r.min_version ? "100 %" : `${r.rollout_percent} %`}
                    </button>
                  </TableCell>
                  <TableCell>{r.min_version ? <bdi>{`< ${r.min_version}`}</bdi> : "—"}</TableCell>
                  <TableCell>{devices[r.version] ?? 0}</TableCell>
                  <TableCell>
                    {r.published_at ? formatDate(r.published_at, lang) : "—"}
                  </TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap text-end rtl:space-x-reverse">
                    {canTransition(r.status, "beta") && r.status !== "suspended" && (
                      <Button size="sm" variant="outline" onClick={() => setStatus(r, "beta")}>
                        {t("dr_status_beta")}
                      </Button>
                    )}
                    {canTransition(r.status, "stable") && (
                      <Button size="sm" onClick={() => setStatus(r, "stable")}>
                        {t("dr_to_stable")}
                      </Button>
                    )}
                    {r.status === "suspended" && (
                      <Button size="sm" variant="outline" onClick={() => setStatus(r, "beta")}>
                        {t("dr_back_to_beta")}
                      </Button>
                    )}
                    {canTransition(r.status, "suspended") && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setStatus(r, "suspended")}
                      >
                        {t("dr_suspend")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t p-3 text-xs text-muted-foreground">
            {fmt(t("dr_devices_summary"), { n: totalDevices })}
            {" "}
            {Object.entries(devices)
              .filter(([v]) => !releases.some((r) => r.version === v))
              .map(([v, n]) => `${v} (${n})`)
              .join(", ") || t("dr_none_lower")}
            .
          </p>
        </Card>
      )}

      <NewReleaseDialog
        open={creating}
        onOpenChange={setCreating}
        releases={releases}
        onCreated={() => qc.invalidateQueries({ queryKey: ["admin-desktop-releases"] })}
      />
    </div>
  );
}

function NewReleaseDialog({
  open,
  onOpenChange,
  releases,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  releases: DesktopRelease[];
  onCreated: () => void;
}) {
  const { t } = useI18n();
  const uploadFn = useServerFn(adminCreateDesktopUpload);
  const createFn = useServerFn(adminCreateDesktopRelease);
  const [version, setVersion] = useState("");
  const [platform, setPlatform] = useState<DesktopPlatform>("win");
  const [installer, setInstaller] = useState<File | null>(null);
  const [blockmap, setBlockmap] = useState<File | null>(null);
  const [notesFr, setNotesFr] = useState("");
  const [notesAr, setNotesAr] = useState("");
  const [rollout, setRollout] = useState(100);
  const [minVersion, setMinVersion] = useState("");
  const [status, setStatus] = useState<"draft" | "beta">("beta");
  const [step, setStep] = useState<string | null>(null);

  // Prefill the version from electron-builder's file name (MediLink-Setup-1.2.3.exe).
  const pickInstaller = (f: File | null) => {
    setInstaller(f);
    const m = f?.name.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\.(?:exe|dmg|AppImage)$/);
    if (m && !version) setVersion(m[1]);
  };

  const latestVersion = releases
    .filter((r) => r.platform === platform)
    .reduce<
      string | null
    >((best, r) => (!best || compareVersions(r.version, best) > 0 ? r.version : best), null);
  const versionError =
    version && !isValidVersion(version)
      ? t("dr_format_expected")
      : version && latestVersion && compareVersions(version, latestVersion) <= 0
        ? fmt(t("dr_must_be_higher"), { version: latestVersion })
        : null;
  const minVersionError =
    minVersion && !isValidVersion(minVersion) ? t("dr_format_expected") : null;
  const canSubmit = Boolean(version && installer && !versionError && !minVersionError && !step);

  const submit = async () => {
    if (!installer) return;
    try {
      setStep(t("dr_hashing"));
      const sha512 = await sha512Base64(installer);
      const urls = await uploadFn({
        data: { version, platform, fileName: installer.name, withBlockmap: Boolean(blockmap) },
      });
      setStep(fmt(t("dr_uploading"), { size: formatSize(installer.size, t) }));
      const bucket = supabase.storage.from("desktop-releases");
      const up = await bucket.uploadToSignedUrl(
        urls.installer.path,
        urls.installer.token,
        installer,
      );
      if (up.error) throw up.error;
      if (blockmap && urls.blockmap) {
        setStep(t("dr_uploading_blockmap"));
        const upB = await bucket.uploadToSignedUrl(
          urls.blockmap.path,
          urls.blockmap.token,
          blockmap,
        );
        if (upB.error) throw upB.error;
      }
      setStep(t("dr_saving"));
      await createFn({
        data: {
          version,
          platform,
          fileName: installer.name,
          storagePath: urls.installer.path,
          blockmapPath: urls.blockmap?.path ?? null,
          sha512,
          size: installer.size,
          notesFr: notesFr.trim() || null,
          notesAr: notesAr.trim() || null,
          rolloutPercent: rollout,
          minVersion: minVersion || null,
          status,
        },
      });
      toast.success(fmt(t("dr_published_toast"), { version, status: t(STATUS_LABEL[status]) }));
      onCreated();
      onOpenChange(false);
      setVersion("");
      setInstaller(null);
      setBlockmap(null);
      setNotesFr("");
      setNotesAr("");
      setMinVersion("");
      setRollout(100);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("dr_publish_failed"));
    } finally {
      setStep(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !step && onOpenChange(v)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("dr_publish")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dr-installer">{t("dr_installer")}</Label>
              <Input
                id="dr-installer"
                type="file"
                accept=".exe,.dmg,.AppImage"
                onChange={(e) => pickInstaller(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-blockmap">{t("dr_blockmap_optional")}</Label>
              <Input
                id="dr-blockmap"
                type="file"
                accept=".blockmap"
                onChange={(e) => setBlockmap(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-version">{t("dr_version")}</Label>
              <Input
                id="dr-version"
                value={version}
                onChange={(e) => setVersion(e.target.value.trim())}
                placeholder="1.1.0"
              />
              {versionError && <p className="text-xs text-destructive">{versionError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>{t("landing_footer_col_platform")}</Label>
              <Select value={platform} onValueChange={(v) => setPlatform(v as DesktopPlatform)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PLATFORM_LABEL) as DesktopPlatform[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {t(PLATFORM_LABEL[p])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-rollout">{t("dr_progressive")}</Label>
              <Input
                id="dr-rollout"
                type="number"
                min={1}
                max={100}
                value={rollout}
                onChange={(e) =>
                  setRollout(Math.min(100, Math.max(1, Number(e.target.value) || 1)))
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-min">{t("dr_mandatory_below")}</Label>
              <Input
                id="dr-min"
                value={minVersion}
                onChange={(e) => setMinVersion(e.target.value.trim())}
                placeholder={t("dr_mandatory_placeholder")}
              />
              {minVersionError && <p className="text-xs text-destructive">{minVersionError}</p>}
              {minVersion && !minVersionError && (
                <p className="text-xs text-muted-foreground">
                  {t("dr_mandatory_note")}
                </p>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-notes-fr">{t("dr_notes_fr")}</Label>
            <Textarea
              id="dr-notes-fr"
              rows={3}
              value={notesFr}
              onChange={(e) => setNotesFr(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-notes-ar">{t("dr_notes_ar")}</Label>
            <Textarea
              id="dr-notes-ar"
              rows={3}
              dir="rtl"
              value={notesAr}
              onChange={(e) => setNotesAr(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("dr_initial_status")}</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as "draft" | "beta")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="beta">{t("dr_initial_beta")}</SelectItem>
                <SelectItem value="draft">{t("dr_initial_draft")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {step && (
            <div className="space-y-1.5" role="status">
              <p className="text-sm text-muted-foreground">{step}</p>
              <Progress value={undefined} className="h-1 animate-pulse" />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={Boolean(step)}>
            {t("cancel")}
          </Button>
          <Button onClick={submit} disabled={!canSubmit}>
            {t("grp_publish")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
