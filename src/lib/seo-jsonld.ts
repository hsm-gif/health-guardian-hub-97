// Helpers to build schema.org JSON-LD blobs for SEO-rich pages.
// Used in TanStack route head() via the `scripts` array.

/**
 * Public address of the site (canonical links, sitemap, RSS, JSON-LD), set at
 * build time by VITE_PUBLIC_SITE_URL; the current Lovable address until the
 * production domain is chosen (docs/PLAN-PERFECTIONNEMENT.md, P3 / A1).
 */
export const SITE_BASE_URL = (
  (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined) ||
  "https://health-guardian-hub-97.lovable.app"
).replace(/\/+$/, "");

export type JsonLd = Record<string, unknown>;

export function physicianJsonLd(p: {
  name: string;
  url: string;
  specialty?: string | null;
  image?: string | null;
  city?: string | null;
  telephone?: string | null;
  description?: string | null;
  rating?: { average: number; count: number } | null;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Physician",
    name: p.name,
    url: p.url.startsWith("http") ? p.url : `${SITE_BASE_URL}${p.url}`,
    ...(p.specialty ? { medicalSpecialty: p.specialty } : {}),
    ...(p.image ? { image: p.image } : {}),
    ...(p.description ? { description: p.description } : {}),
    ...(p.telephone ? { telephone: p.telephone } : {}),
    ...(p.city
      ? {
          address: {
            "@type": "PostalAddress",
            addressLocality: p.city,
          },
        }
      : {}),
    ...(p.rating && p.rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: p.rating.average,
            reviewCount: p.rating.count,
          },
        }
      : {}),
  };
}

export function medicalClinicJsonLd(c: {
  name: string;
  url: string;
  description?: string | null;
  image?: string | null;
  city?: string | null;
  street?: string | null;
  telephone?: string | null;
  openingHours?: string[] | null;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "MedicalClinic",
    name: c.name,
    url: c.url.startsWith("http") ? c.url : `${SITE_BASE_URL}${c.url}`,
    ...(c.description ? { description: c.description } : {}),
    ...(c.image ? { image: c.image } : {}),
    ...(c.telephone ? { telephone: c.telephone } : {}),
    ...(c.city || c.street
      ? {
          address: {
            "@type": "PostalAddress",
            ...(c.street ? { streetAddress: c.street } : {}),
            ...(c.city ? { addressLocality: c.city } : {}),
          },
        }
      : {}),
    ...(c.openingHours && c.openingHours.length ? { openingHours: c.openingHours } : {}),
  };
}

export function medicalOrgJsonLd(o: {
  name: string;
  url: string;
  logo?: string | null;
  description?: string | null;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "MedicalOrganization",
    name: o.name,
    url: o.url.startsWith("http") ? o.url : `${SITE_BASE_URL}${o.url}`,
    ...(o.logo ? { logo: o.logo } : {}),
    ...(o.description ? { description: o.description } : {}),
  };
}

export function articleJsonLd(a: {
  title: string;
  url: string;
  description?: string | null;
  image?: string | null;
  datePublished?: string | null;
  dateModified?: string | null;
  authorName?: string | null;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: a.title,
    url: a.url.startsWith("http") ? a.url : `${SITE_BASE_URL}${a.url}`,
    ...(a.description ? { description: a.description } : {}),
    ...(a.image ? { image: a.image } : {}),
    ...(a.datePublished ? { datePublished: a.datePublished } : {}),
    ...(a.dateModified ? { dateModified: a.dateModified } : {}),
    ...(a.authorName ? { author: { "@type": "Person", name: a.authorName } } : {}),
  };
}

export function faqJsonLd(items: Array<{ q: string; a: string }>): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((it) => ({
      "@type": "Question",
      name: it.q,
      acceptedAnswer: { "@type": "Answer", text: it.a },
    })),
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; url: string }>): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: it.url.startsWith("http") ? it.url : `${SITE_BASE_URL}${it.url}`,
    })),
  };
}

export function productJsonLd(p: {
  name: string;
  url: string;
  description?: string | null;
  image?: string | null;
  price?: number | null;
  currency?: string | null;
  brand?: string | null;
}): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.name,
    url: p.url.startsWith("http") ? p.url : `${SITE_BASE_URL}${p.url}`,
    ...(p.description ? { description: p.description } : {}),
    ...(p.image ? { image: p.image } : {}),
    ...(p.brand ? { brand: { "@type": "Brand", name: p.brand } } : {}),
    ...(p.price != null && p.currency
      ? {
          offers: {
            "@type": "Offer",
            price: p.price,
            priceCurrency: p.currency,
            availability: "https://schema.org/InStock",
          },
        }
      : {}),
  };
}

/** Convenience: wrap a JSON-LD object into the `head().scripts` array entry. */
export function jsonLdScript(obj: JsonLd) {
  return {
    type: "application/ld+json",
    children: JSON.stringify(obj),
  };
}
