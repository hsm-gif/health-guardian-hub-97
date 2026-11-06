// Automatic updates (docs/PLAN-V2.md, lot D1): checks the MediLink update
// server at startup and every 6 hours, downloads in the background and installs
// on restart. electron-updater verifies the SHA-512 of the download and, on
// Windows, the Authenticode signature against the installed app's publisher.
"use strict";

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const CHANNELS = ["stable", "beta"];
const PLATFORM_KEYS = { win32: "win", darwin: "mac", linux: "linux" };

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/;

/** Semver ordering; a pre-release sorts before its release. */
function compareVersions(a, b) {
  const ma = VERSION_RE.exec(a);
  const mb = VERSION_RE.exec(b);
  if (!ma || !mb) return 0;
  for (let i = 1; i <= 3; i++) {
    const d = Number(ma[i]) - Number(mb[i]);
    if (d) return Math.sign(d);
  }
  if (ma[4] === mb[4]) return 0;
  if (!ma[4]) return 1;
  if (!mb[4]) return -1;
  return ma[4].localeCompare(mb[4], "en", { numeric: true });
}

/** Feed URL of the generic provider; electron-updater appends latest.yml. */
function feedUrl(webUrl, channel, nodePlatform) {
  const platform = PLATFORM_KEYS[nodePlatform];
  if (!platform) return null;
  const ch = CHANNELS.includes(channel) ? channel : "stable";
  return new URL(`/api/public/desktop/update/${ch}/${platform}`, webUrl).toString();
}

function notesFrom(info) {
  const fr = Array.isArray(info.releaseNotes)
    ? info.releaseNotes
        .map((n) => n.note)
        .filter(Boolean)
        .join("\n")
    : (info.releaseNotes ?? "");
  return { fr, ar: info.releaseNotesAr ?? "" };
}

class DesktopUpdater {
  /**
   * @param {object} deps
   * @param {import("electron-updater").AppUpdater} deps.autoUpdater
   * @param {string} deps.currentVersion
   * @param {string} deps.webUrl
   * @param {string} [deps.channel]  "stable" (default) or "beta"
   * @param {string} [deps.platform] process.platform
   * @param {(status: object) => void} [deps.onStatus]
   */
  constructor({
    autoUpdater,
    currentVersion,
    webUrl,
    channel = "stable",
    platform = process.platform,
    onStatus = () => {},
  }) {
    this.updater = autoUpdater;
    this.currentVersion = currentVersion;
    this.url = feedUrl(webUrl, channel, platform);
    this.onStatus = onStatus;
    this.timer = null;
    this.status = { state: "idle", currentVersion };
  }

  setStatus(patch) {
    this.status = { ...this.status, ...patch };
    this.onStatus(this.status);
  }

  /** Wires events and schedules checks. Does nothing on unsupported platforms. */
  start() {
    if (!this.url) return false;
    const u = this.updater;
    u.setFeedURL({ provider: "generic", url: this.url });
    u.autoDownload = true;
    u.autoInstallOnAppQuit = true; // a downloaded update always installs on the next restart
    u.allowDowngrade = false;

    u.on("checking-for-update", () => this.setStatus({ state: "checking", error: null }));
    u.on("update-not-available", () =>
      this.setStatus({ state: "up-to-date", checkedAt: new Date().toISOString() }),
    );
    u.on("update-available", (info) =>
      this.setStatus({
        state: "downloading",
        version: info.version,
        percent: 0,
        notes: notesFrom(info),
        mandatory:
          Boolean(info.minVersion) && compareVersions(this.currentVersion, info.minVersion) < 0,
      }),
    );
    u.on("download-progress", (p) =>
      this.setStatus({ state: "downloading", percent: Math.round(p.percent ?? 0) }),
    );
    u.on("update-downloaded", (info) =>
      this.setStatus({ state: "ready", version: info.version, percent: 100 }),
    );
    // Network or server errors are not shown as failures: the next check retries.
    u.on("error", (e) =>
      this.setStatus({
        state: this.status.state === "ready" ? "ready" : "error",
        error: e?.message ?? String(e),
      }),
    );

    this.check();
    this.timer = setInterval(() => this.check(), CHECK_INTERVAL_MS);
    this.timer.unref?.();
    return true;
  }

  async check() {
    if (!this.url || ["checking", "downloading", "ready"].includes(this.status.state))
      return this.status;
    try {
      await this.updater.checkForUpdates();
    } catch (e) {
      this.setStatus({ state: "error", error: e?.message ?? String(e) });
    }
    return this.status;
  }

  /** Restarts into the downloaded version. Caller closes local resources first. */
  install() {
    if (this.status.state !== "ready")
      throw Object.assign(new Error("NO_UPDATE_READY"), { code: "NO_UPDATE_READY" });
    this.updater.quitAndInstall(false, true);
  }

  stop() {
    clearInterval(this.timer);
  }
}

module.exports = { DesktopUpdater, compareVersions, feedUrl, CHECK_INTERVAL_MS };
