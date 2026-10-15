// MediLink service worker (É7, PWA).
// - Static files (hashed /assets/*, icons, fonts): cache first.
// - Pages: network first, cached copy or /offline.html when offline. Pages are
//   rendered without user data (the session lives in the browser), so the
//   cached HTML never holds medical data.
// - Never cached: API, server functions, Supabase. Medical data stays in the
//   encrypted react-query cache (src/lib/offline-vault.ts).
const VERSION = "v1";
const STATIC = `medilink-static-${VERSION}`;
const PAGES = `medilink-pages-${VERSION}`;
const PRECACHE = [
  "/offline.html",
  "/manifest.json",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
];
const MAX_PAGES = 40;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("medilink-") && k !== STATIC && k !== PAGES)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Sign-out: drop cached pages too.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "medilink:wipe") {
    event.waitUntil(caches.delete(PAGES));
  }
});

const isStatic = (url) =>
  url.pathname.startsWith("/assets/") ||
  /\.(?:js|css|woff2?|ttf|png|svg|ico|webp|jpg|jpeg)$/.test(url.pathname) ||
  url.hostname === "fonts.googleapis.com" ||
  url.hostname === "fonts.gstatic.com";

const isPrivate = (res) => /no-store|private/.test(res.headers.get("Cache-Control") || "");

async function trim(cache) {
  const keys = await cache.keys();
  await Promise.all(
    keys.slice(0, Math.max(0, keys.length - MAX_PAGES)).map((k) => cache.delete(k)),
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  if (req.mode === "navigate" && sameOrigin) {
    if (url.pathname.startsWith("/api/")) return;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !isPrivate(res)) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy).then(() => trim(c)));
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req, { cacheName: PAGES });
          return cached || caches.match("/offline.html");
        }),
    );
    return;
  }

  if (!isStatic(url)) return;
  if (sameOrigin && (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_serverFn")))
    return;
  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((res) => {
          if (res.ok || res.type === "opaque") {
            const copy = res.clone();
            caches.open(STATIC).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
