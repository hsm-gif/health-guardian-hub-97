// Static fallback served when server rendering fails. No JS bundle or i18n is
// available here, so the page is bilingual (Arabic + French) and self-styled.
export function renderErrorPage(): string {
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>MediLink — Page indisponible</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <style>
      :root { color-scheme: light dark; --bg: #fafbfc; --fg: #172033; --muted: #64748b; --primary: #3b82f6; --border: #e2e8f0; --card: #fff; }
      @media (prefers-color-scheme: dark) { :root { --bg: #0f1424; --fg: #f1f5f9; --muted: #94a3b8; --primary: #60a5fa; --border: #1e293b; --card: #151c2f; } }
      body { font: 15px/1.6 "DM Sans", "Cairo", system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 30rem; width: 100%; text-align: center; padding: 2rem; background: var(--card); border: 1px solid var(--border); border-radius: 1rem; }
      .logo { width: 48px; height: 48px; margin: 0 auto 1rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.25rem; }
      p { color: var(--muted); margin: 0 0 0.25rem; }
      .ar { font-family: "Cairo", system-ui, sans-serif; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; margin-top: 1.5rem; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.5rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: var(--primary); color: #fff; }
      .secondary { background: transparent; color: var(--fg); border-color: var(--border); }
    </style>
  </head>
  <body>
    <div class="card">
      <img class="logo" src="/favicon.svg" alt="MediLink" />
      <h1>Cette page n'a pas pu se charger</h1>
      <p>Un problème est survenu de notre côté. Réessayez ou revenez à l'accueil.</p>
      <h1 class="ar" dir="rtl" lang="ar" style="margin-top:1rem">تعذّر تحميل هذه الصفحة</h1>
      <p class="ar" dir="rtl" lang="ar">حدث خطأ من جهتنا. أعد المحاولة أو عد إلى الصفحة الرئيسية.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Réessayer · إعادة المحاولة</button>
        <a class="secondary" href="/">Accueil · الرئيسية</a>
      </div>
    </div>
  </body>
</html>`;
}
