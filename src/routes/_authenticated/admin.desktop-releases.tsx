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

export const Route = createFileRoute("/_authenticated/admin/desktop-releases")({
  component: DesktopReleasesPage,
});

const STATUS_LABEL: Record<DesktopReleaseStatus, string> = {
  draft: "Brouillon",
  beta: "Bêta",
  stable: "Stable",
  suspended: "Suspendue",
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
  win: "Windows",
  mac: "macOS",
  linux: "Linux",
};

/** SHA-512 of a file, base64-encoded like electron-builder's latest.yml. */
async function sha512Base64(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-512", await file.arrayBuffer());
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  return btoa(bin);
}

function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

function DesktopReleasesPage() {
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
      toast.success("Version mise à jour");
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
        `Suspendre ${r.version} (${PLATFORM_LABEL[r.platform]}) ? Elle ne sera plus proposée.`,
      )
    )
      return;
    update.mutate({ id: r.id, status });
  };
  const editRollout = (r: DesktopRelease) => {
    const v = prompt(
      "Pourcentage des postes qui reçoivent cette version (1 à 100)",
      String(r.rollout_percent),
    );
    const n = Number(v);
    if (v !== null && Number.isInteger(n) && n >= 1 && n <= 100)
      update.mutate({ id: r.id, rolloutPercent: n });
  };

  return (
    <div className="container mx-auto max-w-6xl py-6">
      <PageHeader
        title="Versions de MediLink Desktop"
        description="Publication des mises à jour : bêta, stable, déploiement progressif et suspension. L'application vérifie les mises à jour à chaque démarrage puis toutes les 6 heures."
        icon={MonitorDown}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Upload className="me-2 h-4 w-4" aria-hidden="true" />
            Publier une version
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
          title="Aucune version publiée"
          description="Publiez l'installeur généré par « npm run dist:win » ou par le script de release."
        />
      ) : (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Version</TableHead>
                <TableHead>Plateforme</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Déploiement</TableHead>
                <TableHead>Obligatoire</TableHead>
                <TableHead>Postes</TableHead>
                <TableHead>Publiée le</TableHead>
                <TableHead className="text-end">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {releases.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">
                    <bdi>{r.version}</bdi>
                    <div className="text-xs text-muted-foreground">{formatSize(r.size)}</div>
                  </TableCell>
                  <TableCell>{PLATFORM_LABEL[r.platform]}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[r.status]}>{STATUS_LABEL[r.status]}</Badge>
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
                    {r.published_at ? new Date(r.published_at).toLocaleDateString("fr-DZ") : "—"}
                  </TableCell>
                  <TableCell className="space-x-1 whitespace-nowrap text-end rtl:space-x-reverse">
                    {canTransition(r.status, "beta") && r.status !== "suspended" && (
                      <Button size="sm" variant="outline" onClick={() => setStatus(r, "beta")}>
                        Bêta
                      </Button>
                    )}
                    {canTransition(r.status, "stable") && (
                      <Button size="sm" onClick={() => setStatus(r, "stable")}>
                        Passer en stable
                      </Button>
                    )}
                    {r.status === "suspended" && (
                      <Button size="sm" variant="outline" onClick={() => setStatus(r, "beta")}>
                        Remettre en bêta
                      </Button>
                    )}
                    {canTransition(r.status, "suspended") && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => setStatus(r, "suspended")}
                      >
                        Suspendre
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="border-t p-3 text-xs text-muted-foreground">
            {totalDevices} ordinateur(s) actif(s). Les versions installées sans release
            correspondante :{" "}
            {Object.entries(devices)
              .filter(([v]) => !releases.some((r) => r.version === v))
              .map(([v, n]) => `${v} (${n})`)
              .join(", ") || "aucune"}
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
      ? "Format attendu : 1.2.3"
      : version && latestVersion && compareVersions(version, latestVersion) <= 0
        ? `Doit être supérieure à ${latestVersion}`
        : null;
  const minVersionError =
    minVersion && !isValidVersion(minVersion) ? "Format attendu : 1.2.3" : null;
  const canSubmit = Boolean(version && installer && !versionError && !minVersionError && !step);

  const submit = async () => {
    if (!installer) return;
    try {
      setStep("Calcul de l'empreinte SHA-512…");
      const sha512 = await sha512Base64(installer);
      const urls = await uploadFn({
        data: { version, platform, fileName: installer.name, withBlockmap: Boolean(blockmap) },
      });
      setStep(`Envoi de l'installeur (${formatSize(installer.size)})…`);
      const bucket = supabase.storage.from("desktop-releases");
      const up = await bucket.uploadToSignedUrl(
        urls.installer.path,
        urls.installer.token,
        installer,
      );
      if (up.error) throw up.error;
      if (blockmap && urls.blockmap) {
        setStep("Envoi du block map…");
        const upB = await bucket.uploadToSignedUrl(
          urls.blockmap.path,
          urls.blockmap.token,
          blockmap,
        );
        if (upB.error) throw upB.error;
      }
      setStep("Enregistrement de la version…");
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
      toast.success(`Version ${version} publiée (${STATUS_LABEL[status]})`);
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
      toast.error(e instanceof Error ? e.message : "Échec de la publication");
    } finally {
      setStep(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !step && onOpenChange(v)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Publier une version</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="dr-installer">Installeur</Label>
              <Input
                id="dr-installer"
                type="file"
                accept=".exe,.dmg,.AppImage"
                onChange={(e) => pickInstaller(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-blockmap">Block map (facultatif)</Label>
              <Input
                id="dr-blockmap"
                type="file"
                accept=".blockmap"
                onChange={(e) => setBlockmap(e.target.files?.[0] ?? null)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-version">Version</Label>
              <Input
                id="dr-version"
                value={version}
                onChange={(e) => setVersion(e.target.value.trim())}
                placeholder="1.1.0"
              />
              {versionError && <p className="text-xs text-destructive">{versionError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Plateforme</Label>
              <Select value={platform} onValueChange={(v) => setPlatform(v as DesktopPlatform)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PLATFORM_LABEL) as DesktopPlatform[]).map((p) => (
                    <SelectItem key={p} value={p}>
                      {PLATFORM_LABEL[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dr-rollout">Déploiement progressif (%)</Label>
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
              <Label htmlFor="dr-min">Obligatoire pour les versions inférieures à</Label>
              <Input
                id="dr-min"
                value={minVersion}
                onChange={(e) => setMinVersion(e.target.value.trim())}
                placeholder="ex. 1.0.3 (faille de sécurité)"
              />
              {minVersionError && <p className="text-xs text-destructive">{minVersionError}</p>}
              {minVersion && !minVersionError && (
                <p className="text-xs text-muted-foreground">
                  Une mise à jour obligatoire est proposée à 100 % des postes.
                </p>
              )}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-notes-fr">Notes de version (français)</Label>
            <Textarea
              id="dr-notes-fr"
              rows={3}
              value={notesFr}
              onChange={(e) => setNotesFr(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dr-notes-ar">Notes de version (arabe)</Label>
            <Textarea
              id="dr-notes-ar"
              rows={3}
              dir="rtl"
              value={notesAr}
              onChange={(e) => setNotesAr(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Statut initial</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as "draft" | "beta")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="beta">Bêta : proposée aux postes du canal bêta</SelectItem>
                <SelectItem value="draft">Brouillon : proposée à personne</SelectItem>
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
            Annuler
          </Button>
          <Button onClick={submit} disabled={!canSubmit}>
            Publier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
