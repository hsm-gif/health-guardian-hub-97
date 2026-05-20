// Client-only tracking helper for storefronts. Imports are safe in browser.

const SESSION_KEY = "sf_session_id";
const CONSENT_KEY = "sf_consent";

function uuid() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = uuid();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export function hasConsent(mode: "required" | "optional" | "disabled"): boolean {
  if (typeof window === "undefined") return false;
  if (mode === "disabled") return false;
  if (mode === "optional") return localStorage.getItem(CONSENT_KEY) !== "denied";
  return localStorage.getItem(CONSENT_KEY) === "granted";
}

export function setConsent(value: "granted" | "denied") {
  if (typeof window === "undefined") return;
  localStorage.setItem(CONSENT_KEY, value);
}

function readUtm() {
  if (typeof window === "undefined") return undefined;
  const p = new URLSearchParams(window.location.search);
  const utm = {
    source: p.get("utm_source") ?? undefined,
    medium: p.get("utm_medium") ?? undefined,
    campaign: p.get("utm_campaign") ?? undefined,
    content: p.get("utm_content") ?? undefined,
    term: p.get("utm_term") ?? undefined,
  };
  return Object.values(utm).some(Boolean) ? utm : undefined;
}

type EventType = "view" | "product_view" | "add_to_cart" | "checkout_start";

export function track(
  storefrontId: string,
  eventType: EventType,
  opts?: { variantId?: string | null },
) {
  if (typeof window === "undefined") return;
  const payload = {
    storefront_id: storefrontId,
    session_id: getSessionId(),
    event_type: eventType,
    variant_id: opts?.variantId ?? null,
    referrer: document.referrer || null,
    utm: readUtm(),
  };
  const body = JSON.stringify(payload);
  const url = "/api/public/track/storefront-event";
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {
    /* fall through */
  }
  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
