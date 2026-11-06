import { useEffect } from "react";
import { hasConsent } from "@/lib/storefront-tracker";

type Props = {
  metaPixelId?: string | null;
  googleAdsId?: string | null;
  ga4MeasurementId?: string | null;
  consentMode: "required" | "optional" | "disabled";
};

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: unknown;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
      push?: unknown;
    };
    _fbq?: unknown;
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function loadMeta(pixelId: string) {
  if (window.fbq) {
    window.fbq("track", "PageView");
    return;
  }
  type FbqStub = ((...args: unknown[]) => void) & {
    callMethod?: (...args: unknown[]) => void;
    queue: unknown[];
    push: unknown;
    loaded: boolean;
    version: string;
  };
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue.push(args);
  } as FbqStub;
  window.fbq = n as unknown as Window["fbq"];
  if (!window._fbq) window._fbq = n;
  n.push = n;
  n.loaded = true;
  n.version = "2.0";
  n.queue = [];
  const s = document.createElement("script");
  s.async = true;
  s.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(s);
  window.fbq!("init", pixelId);
  window.fbq!("track", "PageView");
}

function loadGoogle(ids: string[]) {
  if (!window.dataLayer) window.dataLayer = [];
  if (!window.gtag) {
    window.gtag = function (...args: unknown[]) {
      window.dataLayer!.push(args);
    };
    window.gtag("js", new Date());
  }
  const primary = ids[0];
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${primary}`;
  document.head.appendChild(s);
  for (const id of ids) window.gtag!("config", id);
}

export function PixelLoader({ metaPixelId, googleAdsId, ga4MeasurementId, consentMode }: Props) {
  useEffect(() => {
    if (!hasConsent(consentMode)) return;
    if (metaPixelId) loadMeta(metaPixelId);
    const ids = [ga4MeasurementId, googleAdsId].filter(Boolean) as string[];
    if (ids.length) loadGoogle(ids);
  }, [metaPixelId, googleAdsId, ga4MeasurementId, consentMode]);
  return null;
}

export function trackPixelEvent(
  event: "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase",
  data?: { value?: number; currency?: string },
) {
  if (typeof window === "undefined") return;
  if (window.fbq) {
    try {
      window.fbq("track", event, data);
    } catch {
      /* noop */
    }
  }
  if (window.gtag && event === "Purchase") {
    try {
      window.gtag("event", "conversion", { value: data?.value, currency: data?.currency });
    } catch {
      /* noop */
    }
  }
}
