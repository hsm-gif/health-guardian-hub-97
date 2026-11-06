"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { DesktopUpdater, compareVersions, feedUrl } = require("../src/core/updater");

/** Minimal stand-in for electron-updater's autoUpdater. */
function fakeAutoUpdater() {
  const u = new EventEmitter();
  u.checks = 0;
  u.installed = false;
  u.setFeedURL = (opts) => (u.feed = opts);
  u.checkForUpdates = async () => {
    u.checks++;
    u.emit("checking-for-update");
  };
  u.quitAndInstall = () => (u.installed = true);
  return u;
}

function newUpdater(overrides = {}) {
  const autoUpdater = fakeAutoUpdater();
  const statuses = [];
  const updater = new DesktopUpdater({
    autoUpdater,
    currentVersion: "1.0.0",
    webUrl: "https://medilink.example/",
    platform: "win32",
    onStatus: (s) => statuses.push(s),
    ...overrides,
  });
  return { updater, autoUpdater, statuses };
}

test("feed URL per channel and platform", () => {
  assert.equal(
    feedUrl("https://m.dz", "beta", "win32"),
    "https://m.dz/api/public/desktop/update/beta/win",
  );
  assert.equal(
    feedUrl("https://m.dz", "nope", "darwin"),
    "https://m.dz/api/public/desktop/update/stable/mac",
  );
  assert.equal(feedUrl("https://m.dz", "stable", "aix"), null);
});

test("version ordering", () => {
  assert.ok(compareVersions("1.0.10", "1.0.9") > 0);
  assert.ok(compareVersions("1.1.0-beta.2", "1.1.0") < 0);
  assert.ok(compareVersions("1.1.0-beta.10", "1.1.0-beta.2") > 0);
  assert.equal(compareVersions("2.0.0", "2.0.0"), 0);
});

test("checks at startup with a generic feed and installs on quit", () => {
  const { updater, autoUpdater } = newUpdater();
  assert.equal(updater.start(), true);
  updater.stop();
  assert.deepEqual(autoUpdater.feed, {
    provider: "generic",
    url: "https://medilink.example/api/public/desktop/update/stable/win",
  });
  assert.equal(autoUpdater.autoInstallOnAppQuit, true);
  assert.equal(autoUpdater.allowDowngrade, false);
  assert.equal(autoUpdater.checks, 1);
});

test("download then ready, with release notes in both languages", () => {
  const { updater, autoUpdater, statuses } = newUpdater();
  updater.start();
  updater.stop();
  autoUpdater.emit("update-available", {
    version: "1.1.0",
    releaseNotes: "Corrections",
    releaseNotesAr: "إصلاحات",
  });
  autoUpdater.emit("download-progress", { percent: 42.4 });
  autoUpdater.emit("update-downloaded", { version: "1.1.0" });
  const last = statuses.at(-1);
  assert.equal(last.state, "ready");
  assert.equal(last.version, "1.1.0");
  assert.equal(last.mandatory, false);
  assert.deepEqual(last.notes, { fr: "Corrections", ar: "إصلاحات" });
  assert.ok(statuses.some((s) => s.state === "downloading" && s.percent === 42));
});

test("minVersion above the installed version makes the update mandatory", () => {
  const { updater, autoUpdater } = newUpdater({ currentVersion: "1.0.2" });
  updater.start();
  updater.stop();
  autoUpdater.emit("update-available", { version: "1.0.4", minVersion: "1.0.3" });
  assert.equal(updater.status.mandatory, true);
  autoUpdater.emit("update-available", { version: "1.0.4", minVersion: "1.0.2" });
  assert.equal(updater.status.mandatory, false);
});

test("no new check while a download is ready; install only when ready", async () => {
  const { updater, autoUpdater } = newUpdater();
  updater.start();
  updater.stop();
  assert.throws(() => updater.install(), { code: "NO_UPDATE_READY" });
  autoUpdater.emit("update-downloaded", { version: "1.1.0" });
  await updater.check();
  assert.equal(autoUpdater.checks, 1);
  updater.install();
  assert.equal(autoUpdater.installed, true);
});

test("network errors are retried at the next check", async () => {
  const { updater, autoUpdater } = newUpdater();
  updater.start();
  updater.stop();
  autoUpdater.emit("error", new Error("getaddrinfo ENOTFOUND"));
  assert.equal(updater.status.state, "error");
  await updater.check();
  assert.equal(autoUpdater.checks, 2);
});
