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
      :root { color-scheme: light dark; --bg: #fcf9f5; --fg: #161f30; --muted: #5c6472; --primary: #2d54a0; --on-primary: #fdfcf9; --border: #e7e2d9; --card: #fffefc; }
      @media (prefers-color-scheme: dark) { :root { --bg: #080f1c; --fg: #f5f1ea; --muted: #b1aa9d; --primary: #7aaeef; --on-primary: #080f1c; --border: #1f2a3c; --card: #0f1828; } }
      body { font: 15px/1.6 "DM Sans", "Cairo", system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 30rem; width: 100%; text-align: center; padding: 2rem; background: var(--card); border: 1px solid var(--border); border-radius: 1rem; }
      .logo { width: 48px; height: 48px; margin: 0 auto 1rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.25rem; }
      p { color: var(--muted); margin: 0 0 0.25rem; }
      .ar { font-family: "Cairo", system-ui, sans-serif; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; margin-top: 1.5rem; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.5rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: var(--primary); color: var(--on-primary); }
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
