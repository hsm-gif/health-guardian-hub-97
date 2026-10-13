// MediLink Desktop update server — pure logic shared by the manifest endpoint
// and the admin page (docs/PLAN-V2.md, lot D1).
//
// The desktop app uses electron-updater with a "generic" provider pointed at
//   /api/public/desktop/update/{channel}/{platform}
// and requests latest.yml (Windows), latest-mac.yml or latest-linux.yml there.
// The manifest is emitted as JSON, which is valid YAML for electron-updater's
// parser. Gradual rollout uses electron-updater's own `stagingPercentage`: each
// install draws a stable random id and only updates if it falls in the bucket.

export type DesktopChannel = "stable" | "beta";
export type DesktopPlatform = "win" | "mac" | "linux";
export type DesktopReleaseStatus = "draft" | "beta" | "stable" | "suspended";

export const DESKTOP_CHANNELS: DesktopChannel[] = ["stable", "beta"];
export const DESKTOP_PLATFORMS: DesktopPlatform[] = ["win", "mac", "linux"];

export type DesktopRelease = {
  id: string;
  version: string;
  platform: DesktopPlatform;
  status: DesktopReleaseStatus;
  file_name: string;
  sha512: string;
  size: number;
  blockmap_path: string | null;
  release_notes_fr: string | null;
  release_notes_ar: string | null;
  rollout_percent: number;
  min_version: string | null;
  published_at: string | null;
  created_at: string;
};

/** Manifest file name electron-updater requests for each platform. */
export const MANIFEST_FILE: Record<DesktopPlatform, string> = {
  win: "latest.yml",
  mac: "latest-mac.yml",
  linux: "latest-linux.yml",
};

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function isValidVersion(v: string): boolean {
  return VERSION_RE.test(v);
}

/** Semver ordering (major.minor.patch, a pre-release sorts before its release). */
export function compareVersions(a: string, b: string): number {
  const ma = VERSION_RE.exec(a);
  const mb = VERSION_RE.exec(b);
  if (!ma || !mb) throw new Error(`Invalid version: ${!ma ? a : b}`);
  for (let i = 1; i <= 3; i++) {
    const d = Number(ma[i]) - Number(mb[i]);
    if (d !== 0) return Math.sign(d);
  }
  const pa = ma[4];
  const pb = mb[4];
  if (pa === pb) return 0;
  if (pa === undefined) return 1;
  if (pb === undefined) return -1;
  const ia = pa.split(".");
  const ib = pb.split(".");
  for (let i = 0; i < Math.max(ia.length, ib.length); i++) {
    if (ia[i] === undefined) return -1;
    if (ib[i] === undefined) return 1;
    const na = /^\d+$/.test(ia[i]) ? Number(ia[i]) : NaN;
    const nb = /^\d+$/.test(ib[i]) ? Number(ib[i]) : NaN;
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      if (na !== nb) return Math.sign(na - nb);
    } else if (ia[i] !== ib[i]) {
      // Numeric identifiers sort before alphanumeric ones.
      if (!Number.isNaN(na)) return -1;
      if (!Number.isNaN(nb)) return 1;
      return ia[i] < ib[i] ? -1 : 1;
    }
  }
  return 0;
}

/** Statuses offered on a channel: beta testers also receive stable builds. */
export function offeredStatuses(channel: DesktopChannel): DesktopReleaseStatus[] {
  return channel === "beta" ? ["beta", "stable"] : ["stable"];
}

/** Highest-version release offered on `channel` for `platform`, if any. */
export function pickLatestRelease<
  T extends Pick<DesktopRelease, "version" | "platform" | "status">,
>(releases: T[], channel: DesktopChannel, platform: DesktopPlatform): T | null {
  const statuses = offeredStatuses(channel);
  return releases
    .filter((r) => r.platform === platform && statuses.includes(r.status))
    .reduce<T | null>(
      (best, r) => (!best || compareVersions(r.version, best.version) > 0 ? r : best),
      null,
    );
}

/** True when an install at `currentVersion` must take `release` without delay. */
export function isMandatory(
  currentVersion: string,
  minVersion: string | null | undefined,
): boolean {
  return Boolean(minVersion) && compareVersions(currentVersion, minVersion!) < 0;
}

/**
 * electron-updater manifest. `downloadUrl` is the absolute URL of the installer;
 * electron-updater fetches `${downloadUrl}.blockmap` for differential updates.
 */
export function buildUpdateManifest(release: DesktopRelease, downloadUrl: string) {
  return {
    version: release.version,
    files: [{ url: downloadUrl, sha512: release.sha512, size: release.size }],
    path: downloadUrl,
    sha512: release.sha512,
    releaseDate: release.published_at ?? release.created_at,
    releaseName: `MediLink ${release.version}`,
    releaseNotes: release.release_notes_fr ?? "",
    // Custom fields, read by the desktop app (ignored by electron-updater).
    releaseNotesAr: release.release_notes_ar ?? "",
    minVersion: release.min_version ?? undefined,
    // Mandatory releases go to everyone at once.
    ...(release.rollout_percent < 100 && !release.min_version
      ? { stagingPercentage: release.rollout_percent }
      : {}),
  };
}

/** Allowed status changes from the admin page. */
export function canTransition(from: DesktopReleaseStatus, to: DesktopReleaseStatus): boolean {
  const allowed: Record<DesktopReleaseStatus, DesktopReleaseStatus[]> = {
    draft: ["beta", "stable", "suspended"],
    beta: ["stable", "suspended"],
    stable: ["suspended"],
    // A suspended build can be put back in beta once investigated.
    suspended: ["beta"],
  };
  return allowed[from].includes(to);
}
