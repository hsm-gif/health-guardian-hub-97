// Help centre: contextual matching, language fallback, search, guided tours.
import { loadTs, check, done } from "./load-ts.mjs";

const h = await loadTs("src/lib/help.ts");
const tours = await loadTs("src/lib/help-tours.ts");
const { help } = await loadTs("src/i18n/help.ts");

check("route: exact page", h.routeMatches("/appointments", "/appointments"));
check("route: sub-page", h.routeMatches("/patients/42", "/patients"));
check("route: segment-aware", !h.routeMatches("/patients", "/patient"));
check("route: trailing slash", h.routeMatches("/billing/", "/billing"));

const arts = [
  { slug: "a", route: "/patients" },
  { slug: "b", route: "/patients/new" },
  { slug: "c", route: null },
];
check(
  "context: most specific route wins",
  h.pickContextArticle(arts, "/patients/new")?.slug === "b",
);
check(
  "context: parent route for detail pages",
  h.pickContextArticle(arts, "/patients/42")?.slug === "a",
);
check("context: none", h.pickContextArticle(arts, "/billing") === null);

const art = {
  title_fr: "Titre",
  title_ar: "العنوان",
  title_en: null,
  summary_fr: "R",
  summary_ar: "  ",
  summary_en: null,
};
check("lang: arabic when present", h.localizedField(art, "title", "ar") === "العنوان");
check("lang: french fallback for blank arabic", h.localizedField(art, "summary", "ar") === "R");
check("lang: french fallback for english", h.localizedField(art, "title", "en") === "Titre");
check("lang: tamazight reads french", h.localizedField(art, "title", "ber") === "Titre");

check(
  "search: accents ignored",
  h.normalizeForSearch("Ordonnance électronique") === "ordonnance electronique",
);
check(
  "search: arabic diacritics and alef forms",
  h.normalizeForSearch("أَحْمَد") === h.normalizeForSearch("احمد"),
);
check(
  "search: HTML stripped",
  h.normalizeForSearch("<p>Bonjour <strong>Dr</strong></p>") === "bonjour dr",
);
const doc = {
  title_fr: "Prendre rendez-vous",
  title_ar: "حجز موعد",
  summary_fr: null,
  body_fr: "<p>Choisissez le médecin</p>",
};
check("search: all words, any language", h.articleMatchesQuery(doc, "medecin rendez"));
check("search: arabic query", h.articleMatchesQuery(doc, "موعد"));
check("search: missing word", !h.articleMatchesQuery(doc, "ordonnance"));

check("slug: valid", h.isValidHelpSlug("prendre-rendez-vous"));
check("slug: reserved route", !h.isValidHelpSlug("nouveautes"));
check("slug: invalid characters", !h.isValidHelpSlug("Prendre RDV"));

check(
  "audiences: clinic admin sees clinic and doctor guides",
  h.audiencesForRoles(["clinic_admin"]).join() === "clinic,doctor,all",
);
check("audiences: patient", h.audiencesForRoles(["patient"]).join() === "patient,all");

const ids = tours.TOURS.map((t) => t.id);
check("tours: unique ids", new Set(ids).size === ids.length);
check(
  "tours: ids fit the database check",
  ids.every((id) => /^[a-z0-9-]+$/.test(id)),
);
const missing = tours.TOURS.flatMap((t) => t.steps.flatMap((s) => [s.title, s.body])).filter(
  (k) => !help.fr[k] || !help.ar[k] || !help.en[k],
);
check(
  `tours: every text is translated${missing.length ? ` (missing: ${missing})` : ""}`,
  !missing.length,
);
check(
  "tours: appointments tour for doctors",
  tours.findTour("/appointments", ["doctor"])?.id === "appointments",
);
check("tours: not for patients", tours.findTour("/appointments", ["patient"]) === null);
check(
  "tours: patient record pattern",
  tours.findTour("/patients/abc", ["doctor"])?.id === "patient-record",
);
check("tours: patient list is not the record", tours.findTour("/patients", ["doctor"]) === null);
const t0 = tours.TOURS[0];
check(
  "tours: steps without their element are skipped",
  tours.availableSteps(t0, (sel) => sel.includes("calendar")).length === 2,
);

done();
