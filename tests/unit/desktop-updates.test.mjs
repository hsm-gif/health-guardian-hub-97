// MediLink Desktop update server: version ordering, channel selection, manifest.
import { loadTs, check, done } from "./load-ts.mjs";

const u = await loadTs("src/lib/desktop-updates.ts");

check("semver: patch ordering", u.compareVersions("1.0.10", "1.0.9") > 0);
check("semver: equal", u.compareVersions("2.1.0", "2.1.0") === 0);
check("semver: pre-release before release", u.compareVersions("1.1.0-beta.1", "1.1.0") < 0);
check("semver: numeric pre-release ids", u.compareVersions("1.1.0-beta.10", "1.1.0-beta.2") > 0);
check("semver: invalid version rejected", !u.isValidVersion("1.2") && !u.isValidVersion("v1.2.3"));

const rel = (version, status, platform = "win") => ({ version, status, platform });
const releases = [
  rel("1.0.0", "stable"),
  rel("1.1.0", "stable"),
  rel("1.2.0", "beta"),
  rel("1.3.0", "suspended"),
  rel("1.4.0", "draft"),
  rel("9.0.0", "stable", "mac"),
];
check(
  "stable channel: latest stable only",
  u.pickLatestRelease(releases, "stable", "win")?.version === "1.1.0",
);
check(
  "beta channel: beta and stable",
  u.pickLatestRelease(releases, "beta", "win")?.version === "1.2.0",
);
check(
  "suspended and draft never offered",
  !["1.3.0", "1.4.0"].includes(u.pickLatestRelease(releases, "beta", "win")?.version),
);
check("platforms are separate", u.pickLatestRelease(releases, "stable", "linux") === null);

check("mandatory below min version", u.isMandatory("1.0.2", "1.0.3"));
check("not mandatory at min version", !u.isMandatory("1.0.3", "1.0.3"));
check("not mandatory without min version", !u.isMandatory("1.0.0", null));

const base = {
  id: "00000000-0000-0000-0000-000000000001",
  version: "1.2.0",
  platform: "win",
  status: "stable",
  file_name: "MediLink-Setup-1.2.0.exe",
  sha512: "abc==",
  size: 1234,
  blockmap_path: null,
  release_notes_fr: "Corrections",
  release_notes_ar: "إصلاحات",
  rollout_percent: 25,
  min_version: null,
  published_at: "2026-11-02T10:00:00.000Z",
  created_at: "2026-11-01T10:00:00.000Z",
};
const url = "https://medilink.dz/api/public/desktop/download/x/MediLink-Setup-1.2.0.exe";
const m = u.buildUpdateManifest(base, url);
check(
  "manifest: electron-updater fields",
  m.version === "1.2.0" &&
    m.path === url &&
    m.files[0].sha512 === "abc==" &&
    m.files[0].size === 1234,
);
check("manifest: staged rollout", m.stagingPercentage === 25);
check(
  "manifest: full rollout has no staging",
  !("stagingPercentage" in u.buildUpdateManifest({ ...base, rollout_percent: 100 }, url)),
);
const mandatory = u.buildUpdateManifest({ ...base, min_version: "1.1.0" }, url);
check(
  "manifest: mandatory release goes to everyone",
  !("stagingPercentage" in mandatory) && mandatory.minVersion === "1.1.0",
);
check("manifest: JSON is serializable", JSON.parse(JSON.stringify(m)).releaseNotesAr === "إصلاحات");

check("transitions: beta to stable", u.canTransition("beta", "stable"));
check("transitions: stable cannot go back to beta", !u.canTransition("stable", "beta"));
check("transitions: suspended can be re-tested in beta", u.canTransition("suspended", "beta"));

done();
