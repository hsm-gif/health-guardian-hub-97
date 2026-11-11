// MediLink Desktop — Electron main process.
"use strict";

const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const {
  app,
  BrowserWindow,
  ipcMain,
  net,
  shell,
  Menu,
  safeStorage,
  session: electronSession,
} = require("electron");
const fs = require("node:fs/promises");
const { createClient } = require("@supabase/supabase-js");
const { LocalStore } = require("./core/store");
const { DesktopSession } = require("./core/session");
const {
  pull,
  push,
  datasetsFor,
  writableTables,
  editableTables,
  writeRule,
  canWrite,
  resolveConflict,
} = require("./core/sync");
const { DesktopUpdater } = require("./core/updater");
const { DesktopPrintAgent, isAgentKey } = require("./core/print-agent");
const { isSafeExternalUrl, isPermissionAllowed, isTrustedSender } = require("./core/guard");
const config = require("../config.json");

const IDLE_LOCK_MS = 15 * 60 * 1000;
const RENDERER_DIR = path.join(__dirname, "..", "renderer");

/** Links leave for the browser, the mail or the phone application, nothing else. */
function openExternal(url) {
  if (isSafeExternalUrl(url)) void shell.openExternal(url);
}

// No page embeds another page with its own privileges (<webview>).
app.on("web-contents-created", (_event, contents) => {
  contents.on("will-attach-webview", (e) => e.preventDefault());
});

let store;
let session;
let updater;
let mainWindow;
let printAgent;
let idleTimer;

// Isolated profile for automated tests / support (keeps the real data untouched).
if (process.env.MEDILINK_USER_DATA) app.setPath("userData", process.env.MEDILINK_USER_DATA);

// Single instance: a second launch focuses the existing window.
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

function createSupabase() {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
  });
}

function isOnline() {
  return net.isOnline();
}

function resetIdleTimer() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (store?.unlocked) {
      session.lock();
      mainWindow?.webContents.send("session:locked", { reason: "idle" });
    }
  }, IDLE_LOCK_MS);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: "MediLink",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    backgroundColor: "#fafbfc",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  mainWindow.loadFile(path.join(RENDERER_DIR, "index.html"));

  // The local UI never navigates away; external links open in the browser.
  mainWindow.webContents.on("will-navigate", (e) => e.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
}

/** Full online platform in its own window (only the configured origin). */
function openOnlinePlatform(pathname = "/") {
  // "//host/…" would resolve to another site: only same-origin paths.
  if (typeof pathname !== "string" || !pathname.startsWith("/") || pathname.startsWith("//")) {
    throw Object.assign(new Error("INVALID_PATH"), { code: "INVALID_PATH" });
  }
  const origin = new URL(config.webUrl).origin;
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    title: "MediLink — en ligne",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  // The window stays on the platform: any other address (a link, a redirect)
  // leaves for the browser.
  const stayOnPlatform = (e, url) => {
    let same = false;
    try {
      same = new URL(url).origin === origin;
    } catch {
      same = false;
    }
    if (!same) {
      e.preventDefault();
      openExternal(url);
    }
  };
  win.webContents.on("will-navigate", stayOnPlatform);
  win.webContents.on("will-redirect", stayOnPlatform);
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });
  win.loadURL(new URL(pathname, origin).toString());
}

// -------------------------------------------------------------- print agent
// Shared laboratory printers (docs/LABORATOIRE-PLAN.md, L5): this computer can
// print, for the whole lab, on the printers installed here. Its key is kept
// encrypted by the operating system (safeStorage), never in clear on disk.
const printKeyFile = () => path.join(app.getPath("userData"), "print-agent.key");

async function readPrintKey() {
  try {
    const raw = await fs.readFile(printKeyFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : null;
  } catch {
    return null;
  }
}

/** Silent print of an HTML document on a named printer of this computer. */
async function printHtmlSilently(html, { deviceName, widthMm, heightMm }) {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, javascript: false },
  });
  try {
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const size =
      widthMm && heightMm
        ? { pageSize: { width: Math.round(widthMm * 1000), height: Math.round(heightMm * 1000) } }
        : {};
    await new Promise((resolve, reject) =>
      win.webContents.print(
        {
          silent: true,
          deviceName,
          printBackground: true,
          margins: { marginType: "none" },
          ...size,
        },
        (ok, reason) => (ok ? resolve() : reject(new Error(reason || "print failed"))),
      ),
    );
  } finally {
    win.destroy();
  }
}

async function startPrintAgent() {
  printAgent?.stop();
  printAgent = null;
  const key = await readPrintKey();
  if (!key) return;
  printAgent = new DesktopPrintAgent({
    server: config.webUrl,
    key,
    printHtml: printHtmlSilently,
    onStatus: (status) => mainWindow?.webContents.send("printAgent:status", status),
  });
  printAgent.start();
}

// ----------------------------------------------------------------------- IPC
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    // Only the local interface: never a page of the online window.
    if (!isTrustedSender(event.senderFrame?.url, RENDERER_DIR)) {
      return { ok: false, code: "FORBIDDEN_SENDER", message: "FORBIDDEN_SENDER" };
    }
    resetIdleTimer();
    try {
      return { ok: true, data: await fn(...args) };
    } catch (e) {
      return { ok: false, code: e.code ?? "ERROR", message: e.message };
    }
  });
}

async function syncNow() {
  if (!session.online) throw Object.assign(new Error("OFFLINE"), { code: "OFFLINE" });
  const sent = await push(session.supabase, store);
  const pulled = await pull(session.supabase, store, session.profile.roles);
  return { sent, pulled, at: new Date().toISOString() };
}

function registerIpc() {
  handle("app:info", async () => {
    const device = await store.getDevice();
    return {
      version: app.getVersion(),
      online: isOnline(),
      activated: Boolean(device),
      // Offline unlock closed (30 days, clock set back, session refused): the
      // interface asks for the online verification again.
      reverify: await session.reverifyRequired(),
      email: device?.email ?? null,
      fullName: device?.full_name ?? null,
      verifiedAt: device?.verified_at ?? null,
      unlocked: store.unlocked,
      webUrl: config.webUrl,
    };
  });

  handle("session:activate", async ({ email, password }) => {
    if (!isOnline()) throw Object.assign(new Error("OFFLINE"), { code: "OFFLINE" });
    return session.activate(email, password);
  });
  handle("session:verifyMfa", async ({ code }) => session.verifyMfa(code));

  handle("session:unlock", async ({ password }) => {
    const res = await session.unlock(password);
    let connection = "offline";
    if (isOnline()) connection = await session.resumeOnline().catch(() => "offline");
    if (connection === "revoked")
      throw Object.assign(new Error("DEVICE_REVOKED"), { code: "DEVICE_REVOKED" });
    if (connection === "reauth")
      throw Object.assign(new Error("REAUTH_REQUIRED"), { code: "REAUTH_REQUIRED" });
    return { ...res, connection };
  });

  handle("session:lock", async () => session.lock());
  handle("session:forget", async () => session.forget());

  handle("session:status", async () => ({
    unlocked: store.unlocked,
    online: session.online && isOnline(),
    profile: session.profile,
    datasets: session.profile ? datasetsFor(session.profile.roles).map((d) => d.tbl) : [],
    writable: session.profile ? writableTables(session.profile.roles) : [],
    editable: session.profile ? editableTables(session.profile.roles) : [],
    counts: store.unlocked ? await store.counts() : {},
    syncStates: await store.allSyncStates(),
    pending: store.unlocked
      ? (await store.pendingChanges()).map(({ seq, tbl, op, status, error, created_at }) => ({
          seq,
          tbl,
          op,
          status,
          error,
          created_at,
        }))
      : [],
  }));

  handle("data:list", async ({ tbl }) => {
    const allowed = datasetsFor(session.profile?.roles ?? []).map((d) => d.tbl);
    if (!allowed.includes(tbl)) throw new Error("FORBIDDEN_TABLE");
    return store.listRecords(tbl);
  });

  handle("data:create", async ({ tbl, row }) => {
    const roles = session.profile?.roles ?? [];
    if (!canWrite(roles, tbl, "insert")) throw new Error("FORBIDDEN_TABLE");
    const owner = writeRule(roles, tbl).owner;
    const record = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() };
    if (owner) record[owner] = session.profile.user_id;
    await store.queueChange(tbl, "insert", record);
    if (session.online && isOnline()) await push(session.supabase, store).catch(() => {});
    return record;
  });

  // D5: offline edit of an existing record (only the changed fields are sent).
  handle("data:update", async ({ tbl, id, patch }) => {
    if (!canWrite(session.profile?.roles ?? [], tbl, "update")) throw new Error("FORBIDDEN_TABLE");
    const clean = Object.fromEntries(
      Object.entries(patch ?? {}).filter(
        ([k]) =>
          !["id", "doctor_id", "user_id", "created_at", "updated_at", "_pending"].includes(k),
      ),
    );
    await store.queueChange(tbl, "update", { ...clean, id });
    if (session.online && isOnline()) await push(session.supabase, store).catch(() => {});
    return store.getRecord(tbl, id);
  });

  // D7: conflicts between an offline edit and a newer server version.
  handle("sync:conflicts", async () =>
    (await store.pendingChanges())
      .filter((c) => c.status === "conflict")
      .map(({ seq, tbl, record_id, row, server, created_at }) => ({
        seq,
        tbl,
        record_id,
        mine: row,
        theirs: server,
        created_at,
      })),
  );
  handle("sync:resolve", async ({ seq, choice }) => {
    await resolveConflict(store, seq, choice);
    if (choice === "mine" && session.online && isOnline())
      await push(session.supabase, store).catch(() => {});
  });

  handle("sync:now", syncNow);

  handle(
    "update:status",
    async () => updater?.status ?? { state: "disabled", currentVersion: app.getVersion() },
  );
  handle("update:check", async () => updater?.check());
  handle("update:install", async () => {
    if (updater?.status.state !== "ready")
      throw Object.assign(new Error("NO_UPDATE_READY"), { code: "NO_UPDATE_READY" });
    // Close the local database cleanly before the installer replaces the app.
    await store.close();
    updater.install();
  });
  handle("app:openOnline", async ({ pathname }) => openOnlinePlatform(pathname));
  handle("printAgent:status", async () => ({
    configured: Boolean(printAgent),
    encryption: safeStorage.isEncryptionAvailable(),
    printers: (await mainWindow?.webContents.getPrintersAsync())?.map((p) => p.name) ?? [],
    ...(printAgent?.status ?? { state: "stopped" }),
  }));
  handle("printAgent:configure", async ({ key }) => {
    if (!isAgentKey(key)) throw Object.assign(new Error("INVALID_KEY"), { code: "INVALID_KEY" });
    if (!safeStorage.isEncryptionAvailable())
      throw Object.assign(new Error("NO_ENCRYPTION"), { code: "NO_ENCRYPTION" });
    await fs.writeFile(printKeyFile(), safeStorage.encryptString(key.trim()), { mode: 0o600 });
    await startPrintAgent();
    return true;
  });
  handle("printAgent:disable", async () => {
    printAgent?.stop();
    printAgent = null;
    await fs.rm(printKeyFile(), { force: true });
    return true;
  });
}

// ---------------------------------------------------------------- lifecycle
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  // Electron grants every permission by default: camera, microphone,
  // notifications… only for the pages of the online platform.
  const allowed = (url, permission) => isPermissionAllowed(config.webUrl, url, permission);
  electronSession.defaultSession.setPermissionRequestHandler(
    (contents, permission, callback, details) =>
      callback(allowed(details?.requestingUrl || contents?.getURL(), permission)),
  );
  electronSession.defaultSession.setPermissionCheckHandler(
    (contents, permission, requestingOrigin) =>
      allowed(requestingOrigin || contents?.getURL(), permission),
  );
  store = await new LocalStore(path.join(app.getPath("userData"), "medilink-db")).open();
  session = new DesktopSession({
    store,
    createSupabase,
    deviceInfo: {
      name: os.hostname(),
      platform: `${process.platform}-${process.arch}`,
      appVersion: app.getVersion(),
    },
  });
  registerIpc();
  createWindow();
  void startPrintAgent();

  // Packaged builds only: a development run has no installer to update.
  if (app.isPackaged) {
    const { autoUpdater } = require("electron-updater");
    updater = new DesktopUpdater({
      autoUpdater,
      currentVersion: app.getVersion(),
      webUrl: config.webUrl,
      channel: config.updateChannel,
      onStatus: (status) => mainWindow?.webContents.send("update:status", status),
    });
    updater.start();
  }

  // Background sync every 5 minutes while unlocked and online.
  setInterval(
    () => {
      if (store.unlocked && session.online && isOnline()) {
        syncNow()
          .then((r) => mainWindow?.webContents.send("sync:done", r))
          .catch(() => {});
      }
    },
    5 * 60 * 1000,
  );
});

app.on("window-all-closed", async () => {
  if (store) await store.close();
  app.quit();
});
