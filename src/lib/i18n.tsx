import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import arPack from "virtual:i18n-pack/ar";

export type Lang = "ar" | "fr" | "en" | "ber";

export const LANGS: { code: Lang; label: string; flag: string; dir: "rtl" | "ltr" }[] = [
  { code: "fr", label: "Français", flag: "FR", dir: "ltr" },
  { code: "ar", label: "العربية", flag: "ع", dir: "rtl" },
  { code: "en", label: "English", flag: "EN", dir: "ltr" },
  { code: "ber", label: "Tamaziɣt", flag: "ⵣ", dir: "ltr" },
];

type Dict = Record<string, string>;

// One dictionary per language, built from src/i18n by the vite plugin
// scripts/vite-i18n-packs.mjs (É10). Arabic ships in the entry: the server
// renders and hydrates in Arabic. The other languages are fetched on demand,
// each already holding its French fallback (English, Tamazight).
const dicts: Partial<Record<Lang, Dict>> = { ar: arPack };
const LOADERS: Record<Exclude<Lang, "ar">, () => Promise<{ default: Dict }>> = {
  fr: () => import("virtual:i18n-pack/fr"),
  en: () => import("virtual:i18n-pack/en"),
  ber: () => import("virtual:i18n-pack/ber"),
};

async function loadDict(lang: Lang): Promise<Dict> {
  const known = dicts[lang];
  if (known) return known;
  const pack = (await LOADERS[lang as Exclude<Lang, "ar">]()).default;
  dicts[lang] = pack;
  return pack;
}

type I18nCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string) => string;
  dir: "rtl" | "ltr";
  /** The saved language is loaded and shown (false during the Arabic SSR render). */
  ready: boolean;
};

const I18nContext = createContext<I18nCtx | null>(null);

const SUPPORTED: readonly Lang[] = ["ar", "fr", "en", "ber"];

function detectInitialLang(): Lang {
  if (typeof window === "undefined") return "ar";
  const saved = localStorage.getItem("lang");
  if (saved && (SUPPORTED as readonly string[]).includes(saved)) return saved as Lang;
  const nav = navigator.language?.slice(0, 2).toLowerCase();
  if (nav && (SUPPORTED as readonly string[]).includes(nav)) return nav as Lang;
  return "ar";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  // Initial state must match the SSR shell (`ar`) so the first render is
  // consistent. A pre-hydration inline script in RootShell reads the saved
  // preference from localStorage and updates <html lang/dir> before React
  // hydrates, so the user never sees an FR→AR flash. Once mounted we sync the
  // React state to the same detected value.
  const [lang, setLangState] = useState<Lang>("ar");

  const [ready, setReady] = useState(false);
  useEffect(() => {
    const detected = detectInitialLang();
    let cancelled = false;
    // Arabic is already there; another language switches once its pack arrived.
    loadDict(detected)
      .catch(() => null)
      .then((pack) => {
        if (cancelled) return;
        if (pack) setLangState(detected);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      // Hydrated and rendered in the saved language (waited for by browser tests).
      if (ready) document.documentElement.dataset.i18nReady = lang;
    }
  }, [lang, ready]);

  const setLang = (l: Lang) => {
    if (typeof window !== "undefined") localStorage.setItem("lang", l);
    loadDict(l).then(
      () => setLangState(l),
      () => {
        // Pack unreachable (offline, first visit): stay in the current language.
      },
    );
  };

  const dict = dicts[lang] ?? arPack;
  const t = (key: string) => dict[key] ?? key;
  const dir: "rtl" | "ltr" = lang === "ar" ? "rtl" : "ltr";

  return (
    <I18nContext.Provider value={{ lang, setLang, t, dir, ready }}>{children}</I18nContext.Provider>
  );
}

/** Fills {placeholders} in a translated string: fmt(t("tour_step_of"), { n: 1, total: 4 }). */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/**
 * Text of a caught error: server functions throw `Error(messageKey)`, so the
 * key is translated; any other message (a database error) is shown as is.
 */
export function errorText(e: unknown, t: (key: string) => string, fallbackKey = "error"): string {
  const msg = e instanceof Error ? e.message : typeof e === "string" ? e : "";
  return msg ? t(msg) : t(fallbackKey);
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}

/** For screens the router may render above the providers (root pending state): null there. */
export function useOptionalI18n() {
  return useContext(I18nContext);
}
