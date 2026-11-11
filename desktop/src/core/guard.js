// Rules of the Electron shell, kept apart from Electron so they are tested
// (docs/PLAN-RENFORCEMENT.md, R9):
//   - what may be handed to the operating system (shell.openExternal);
//   - which pages may use the camera, the microphone, notifications…;
//   - which pages may talk to the main process.
"use strict";

// A link from a page never starts a local program or opens a local file.
const EXTERNAL_PROTOCOLS = new Set(["https:", "mailto:", "tel:"]);

/** True when `url` may be opened by the operating system. */
function isSafeExternalUrl(url) {
  try {
    return EXTERNAL_PROTOCOLS.has(new URL(String(url)).protocol);
  } catch {
    return false;
  }
}

// What the online platform uses: teleconsultation (camera, microphone, full
// screen), reminders, copy buttons, doctors nearby.
const PLATFORM_PERMISSIONS = new Set([
  "media",
  "fullscreen",
  "notifications",
  "clipboard-sanitized-write",
  "geolocation",
]);

function originOf(url) {
  try {
    return new URL(String(url)).origin;
  } catch {
    return null;
  }
}

/**
 * Electron grants every permission by default. Only the pages of the online
 * platform get the ones above; the local interface and any other page get none.
 * @param {string} platformUrl  address of the online platform (config.webUrl)
 * @param {string} requestingUrl  page that asks
 * @param {string} permission  Electron permission name
 */
function isPermissionAllowed(platformUrl, requestingUrl, permission) {
  const platform = originOf(platformUrl);
  // HTTPS, or the developer's local server.
  if (!platform || !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(platform))
    return false;
  return originOf(requestingUrl) === platform && PLATFORM_PERMISSIONS.has(permission);
}

/** Only the local interface (a file of the application) talks to the main process. */
function isTrustedSender(senderUrl, rendererDir) {
  try {
    const u = new URL(String(senderUrl));
    if (u.protocol !== "file:") return false;
    const dir = String(rendererDir).replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
    const path = decodeURIComponent(u.pathname)
      .replace(/^\/([a-z]:)/i, "$1")
      .toLowerCase();
    return path.startsWith(`${dir}/`);
  } catch {
    return false;
  }
}

module.exports = { isSafeExternalUrl, isPermissionAllowed, isTrustedSender };
