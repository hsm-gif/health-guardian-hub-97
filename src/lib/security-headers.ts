// Security headers set on every response of the platform
// (docs/PLAN-RENFORCEMENT.md, R3). Pure: tested by
// tests/unit/security-headers.test.mjs.
//
// - No other site may display the platform in a frame (clickjacking of a
//   prescription, a consent or a payment). The Lovable editor previews its
//   own hosting (*.lovable.app) in a frame: allowed there only.
// - The browser never guesses a content type (a file served as text stays
//   text) and only talks HTTPS to the platform once it has seen it in HTTPS.
// - Camera, microphone, screen sharing and location are used by the platform
//   itself (teleconsultation, identity check, nearby doctors), never by a
//   frame of another site; sensors and device access it does not use are off.
//
// A full script policy (script-src with nonces) is not set here: the pages
// are rendered with inline hydration scripts; see the plan (R3, remaining).

const LOVABLE_HOSTS = /\.(lovable\.app|lovableproject\.com)$/i;
const LOVABLE_EDITOR = "https://lovable.dev https://*.lovable.dev https://*.lovable.app";

const PERMISSIONS = [
  "camera=(self)",
  "microphone=(self)",
  "display-capture=(self)",
  "geolocation=(self)",
  "fullscreen=(self)",
  "accelerometer=()",
  "gyroscope=()",
  "magnetometer=()",
  "usb=()",
  "serial=()",
  "bluetooth=()",
  "hid=()",
  "midi=()",
  "payment=()",
  "browsing-topics=()",
].join(", ");

/** Header names and values for a response to `requestUrl`. */
export function securityHeaders(requestUrl: string): Record<string, string> {
  let url: URL | null = null;
  try {
    url = new URL(requestUrl);
  } catch {
    url = null;
  }
  const lovablePreview = !!url && LOVABLE_HOSTS.test(url.hostname);
  const ancestors = lovablePreview ? `'self' ${LOVABLE_EDITOR}` : "'self'";

  const headers: Record<string, string> = {
    "Content-Security-Policy": `frame-ancestors ${ancestors}; base-uri 'self'; object-src 'none'`,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": PERMISSIONS,
  };
  // X-Frame-Options has no allow-list: left out where the editor preview frames the site.
  if (!lovablePreview) headers["X-Frame-Options"] = "SAMEORIGIN";
  // Never on plain HTTP (local development, a test server on the local network).
  if (url?.protocol === "https:") {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}

/**
 * The same response with the security headers. A header already set by the
 * route (a stricter policy on a download, for instance) is kept.
 */
export function withSecurityHeaders(response: Response, requestUrl: string): Response {
  // A protocol switch (WebSocket) carries no document: left untouched.
  if (response.status === 101) return response;
  const wanted = securityHeaders(requestUrl);
  const apply = (target: Headers) => {
    for (const [name, value] of Object.entries(wanted)) {
      if (!target.has(name)) target.set(name, value);
    }
  };
  try {
    apply(response.headers);
    return response;
  } catch {
    // Immutable headers (a response relayed from fetch): copy it.
    const copy = new Response(response.body, response);
    apply(copy.headers);
    return copy;
  }
}
