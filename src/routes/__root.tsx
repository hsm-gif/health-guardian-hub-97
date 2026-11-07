import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useLocation,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/auth";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { pageTitle } from "@/lib/page-titles";
import { installClientErrorReporting, reportClientError } from "@/lib/monitoring/client";
import { OfflineBanner } from "@/components/OfflineBanner";
import { LanguageSync } from "@/components/LanguageSync";
import { THEME_BOOTSTRAP, ThemeProvider } from "@/lib/theme";

import appCss from "../styles.css?url";

// Root-level 404/error screens may render outside the providers tree, so
// they read the language from <html lang> instead of the i18n context.
const ROOT_TEXT = {
  ar: {
    notFound: "الصفحة غير موجودة",
    notFoundDesc: "الصفحة المطلوبة غير موجودة أو تم نقلها.",
    home: "العودة إلى الرئيسية",
    error: "حدث خطأ",
    errorDesc: "تعذّر تحميل هذه الصفحة. حاول مرة أخرى بعد قليل.",
    retry: "إعادة المحاولة",
  },
  fr: {
    notFound: "Page introuvable",
    notFoundDesc: "La page demandée n'existe pas ou a été déplacée.",
    home: "Retour à l'accueil",
    error: "Une erreur est survenue",
    errorDesc: "Nous n'avons pas pu charger cette page. Réessayez dans un instant.",
    retry: "Réessayer",
  },
  en: {
    notFound: "Page not found",
    notFoundDesc: "The page you requested doesn't exist or has moved.",
    home: "Back to home",
    error: "Something went wrong",
    errorDesc: "We couldn't load this page. Please try again in a moment.",
    retry: "Try again",
  },
} as const;

function useRootText() {
  const [lang, setLang] = useState<keyof typeof ROOT_TEXT>("ar");
  useEffect(() => {
    const l = document.documentElement.lang;
    setLang(l === "fr" || l === "ber" ? "fr" : l === "en" ? "en" : "ar");
  }, []);
  return ROOT_TEXT[lang];
}

function NotFoundComponent() {
  const txt = useRootText();
  return (
    <div
      data-page-state="not-found"
      className="flex min-h-[70vh] items-center justify-center bg-background px-4"
    >
      <div className="max-w-md text-center">
        <p className="font-display text-7xl font-bold text-primary">404</p>
        <h1 className="mt-4 text-xl font-semibold">{txt.notFound}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{txt.notFoundDesc}</p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          {txt.home}
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  useEffect(() => reportClientError(error), [error]);
  const router = useRouter();
  const txt = useRootText();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">{txt.error}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{txt.errorDesc}</p>
        <div className="mt-6 flex justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            {txt.retry}
          </button>
          <Link to="/" className="rounded-md border px-4 py-2 text-sm font-medium">
            {txt.home}
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#fcf9f5", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#080f1c", media: "(prefers-color-scheme: dark)" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "mobile-web-app-capable", content: "yes" },
      { title: "MediLink — Plateforme de santé moderne" },
      {
        name: "description",
        content:
          "Rendez-vous, téléconsultation, dossier patient, laboratoire, pharmacie — une plateforme santé unifiée, sécurisée et moderne.",
      },
      { property: "og:title", content: "MediLink — Plateforme de santé moderne" },
      { property: "og:description", content: "La santé connectée, simple et sécurisée." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500..700&family=Reem+Kufi:wght@500..700&family=DM+Sans:wght@400;500;600;700&family=Cairo:wght@400;500;600;700&family=Noto+Sans+Tifinagh&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

// Runs before React hydrates: aligns <html lang/dir> with the user's
// saved language preference so RTL/LTR never "flashes" from the SSR default.
const LANG_BOOTSTRAP = `(()=>{try{var s=["ar","fr","en","ber"];var l=localStorage.getItem("lang");if(!l||s.indexOf(l)<0){var n=(navigator.language||"").slice(0,2).toLowerCase();l=s.indexOf(n)>=0?n:"ar";}var e=document.documentElement;e.lang=l;e.dir=l==="ar"?"rtl":"ltr";}catch(_){}})();`;

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: LANG_BOOTSTRAP }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// Tab title of public pages in the reader's language (src/lib/page-titles.ts).
function DocumentTitle() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const title = pageTitle(pathname, t);
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    installClientErrorReporting();
    import("@/integrations/supabase/server-fn-fetch");
    // PWA: offline pages and static files (public/sw.js). Production only, so
    // the dev server never serves stale modules.
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <I18nProvider>
          <AuthProvider>
            <OfflineBanner />
            <DocumentTitle />
            <LanguageSync />
            <Outlet />
            <Toaster richColors position="top-center" />
          </AuthProvider>
        </I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
