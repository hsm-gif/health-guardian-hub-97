## Objectif

Garantir une traduction complète (FR / AR / EN / Tamazight) et sémantiquement correcte sur les pages prioritaires : **Public + Auth + Dashboard** (~15 pages).

## État actuel constaté

| Locale | Clés définies | État |
|---|---|---|
| FR | ~328 + landing | Canonique, complet |
| AR | ~328 + landing | Complet |
| EN | ~33 + landing | Tombe en FR pour le reste |
| Tamazight (`ber`) | landing seul | Tombe en FR pour le reste |
| `es` | ~33 (mort) | Plus dans `LANGS` → à supprimer |

De plus, certaines pages contiennent des libellés français codés en dur (ex. `notifications.tsx`, dialogues d'auth, en-têtes admin) qui ignorent la langue choisie.

## Périmètre (pages prioritaires)

Routes publiques & auth :
`index.tsx`, `login.tsx`, `signup.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `mfa-challenge.tsx`, `about.tsx`, `contact.tsx`, `faq.tsx`, `pricing.tsx`, `press.tsx`, `legal.privacy.tsx`, `legal.terms.tsx`.

Auth + dashboard :
`_authenticated/dashboard.tsx`, `_authenticated/profile.tsx`, `_authenticated/notifications.tsx`, `_authenticated/change-password.tsx`, `_authenticated/security.tsx`, `components/AppHeader.tsx`, `components/OfflineBanner.tsx`.

## Étapes

1. **Nettoyage i18n**
   - Retirer le dict `es` mort et le type `Lang` correspondant.
   - Fixer le fallback : `en`/`ber` → `fr`. Aucune chaîne brute renvoyée si la clé existe en FR.

2. **Extraction des chaînes en dur** sur les pages du périmètre
   - Scanner chaque fichier ciblé, repérer les littéraux JSX français (titres, labels, placeholders, toasts, aria-label, meta).
   - Remplacer par `t("…")` avec une convention de nommage cohérente (`page_section_role`, ex. `notifications_empty_title`).
   - Ajouter toutes les nouvelles clés dans `ar` et `fr` (source de vérité humaine bilingue).

3. **Auto-traduction EN + Tamazight via Lovable AI Gateway**
   - Script `scripts/translate-i18n.ts` exécuté localement (Bun) :
     - lit le dict `fr` de `src/lib/i18n.tsx`,
     - pour chaque clé absente de `en` puis de `ber`, appelle `https://ai.gateway.lovable.dev/v1/chat/completions` avec `google/gemini-3-flash-preview`,
     - prompt système strict (« traduis FR→EN » / « FR→Tamaziɣt en alphabet latin amazigh standard, contexte médical »),
     - sortie en lots de 30 clés en JSON structuré (tool calling) pour éviter les hallucinations,
     - écrit `landingEn` complet et un nouveau dict `ber` complet directement dans `src/lib/i18n.tsx` (entre des marqueurs `// AUTOGEN-START / AUTOGEN-END`).
   - Glossaire forcé : `MediLink` (jamais traduit), `RDV → Appointment / asuref`, `Ordonnance → Prescription / tarrayt`, etc., injecté dans le prompt système.

4. **Vérification**
   - Lancer le script, vérifier que `en` et `ber` couvrent 100% des clés de `fr`.
   - Switch manuel des 4 langues sur 3 pages clés (landing, login, dashboard) via le préview pour confirmer le rendu (RTL pour AR, LTR pour les 3 autres).
   - Vérifier qu'aucune chaîne française ne fuit en mode EN/BER.

## Détails techniques

- `auto-translate.functions.ts` existant n'est pas réutilisé : il est conçu pour des chaînes utilisateur dynamiques en runtime. Pour l'i18n statique on génère **au build-time** (script local) afin de figer les traductions dans le bundle et garder le préview rapide.
- Le script utilise `tool_choice` forcé pour recevoir un objet `{ translations: { key: value } }` strict — pas de markdown ni d'explications parasites.
- Coût estimé : ~376 clés × 2 langues, en lots de 30 → ~25 appels Gemini Flash, soit quelques centièmes de crédit.
- Aucun changement de schéma DB, aucun changement de logique métier.

## Hors périmètre (à traiter dans un prochain message)

- Modules patients, cliniques, laboratoire, boutique, ads, admin (~85 pages restantes). Même méthode applicable ensuite, message par message.
- Tamazight en tifinagh : actuellement on garde le translittéré latin (plus lisible web). Conversion tifinagh possible plus tard si demandée.

## Fichiers modifiés

- `src/lib/i18n.tsx` — nettoyage `es`, ajout de clés, dicts EN + BER complétés.
- ~15 fichiers de routes/composants du périmètre — remplacement des littéraux par `t()`.
- `scripts/translate-i18n.ts` — nouveau, utilitaire one-shot.
