## Audit de sécurité — synthèse

Sources utilisées : scanner Lovable (Supabase/Supabase‑Lov/Supply‑chain — 0 résultat persistant après les correctifs récents), linter Postgres Supabase (108 avertissements), revue statique du code (`src/lib/*.functions.ts`, `src/routes/api/public/**`, middlewares Supabase, storage).

### Score global
- **Aucun finding critique actif** côté scanner (les 3 findings critiques précédents — bucket `chat_attachments` public, realtime `messages`, `waiting_room_queue` PII — ont été corrigés).
- **108 warnings** au linter Postgres, tous concentrés sur 4 catégories récurrentes.
- Quelques **points d'amélioration applicatifs** identifiés à la lecture du code.

### Findings par catégorie (linter Postgres)

| # | Catégorie | Count | Sévérité réelle | Effort |
|---|---|---|---|---|
| 1 | `SECURITY DEFINER` exécutables par `anon`/`authenticated` (0028 + 0029) | ~98 | Moyen — surface d'attaque élargie, plusieurs fonctions n'ont pas besoin d'être publiques | Moyen |
| 2 | `function_search_path_mutable` (0011) | 1 | Moyen — injection via `search_path` sur fonctions SECURITY DEFINER | Faible |
| 3 | `extension_in_public` (0014) | 4 | Faible — hygiène, extensions à isoler dans `extensions` schema | Faible |
| 4 | `public_bucket_allows_listing` (0025) | 5 | Moyen — policies `storage.objects` trop larges, permet le listing des fichiers | Faible |

### Observations applicatives complémentaires
- `payment_provider_secrets` et `calendar_links` chiffrés AES‑GCM, mais la clé se replie sur `SUPABASE_SERVICE_ROLE_KEY` si `PAYMENT_ENCRYPTION_KEY`/`APP_SECRETS_KEY` absents — **à figer sur une vraie clé dédiée**.
- Les routes `src/routes/api/public/**` (webhooks Stripe / SATIM / EDAHABIA, HL7/ASTM, hooks cron) : vérifier que **chaque handler vérifie une signature ou un secret partagé** (audit ciblé nécessaire, à documenter).
- `api_keys` : rotation possible mais pas de politique d'expiration automatique — ajouter `expires_at` et une purge planifiée.
- MFA TOTP présente mais **non forcée serveur‑side** pour les rôles sensibles (admin, doctor) — le blocage n'existe qu'au niveau UI.
- Pas de rate‑limiting global sur les `createServerFn` (uniquement sur `api_keys` publiques) — envisager un limiteur par IP/utilisateur sur les endpoints coûteux (AI Gateway, exports).
- `robots.txt` / `sitemap.xml` : vérifier qu'aucune route `_authenticated` ne fuit dans le sitemap.
- Password HIBP check et durée de session Supabase Auth : à activer/aligner via `configure_auth`.

---

## Plan d'améliorations (par vagues)

### Vague 1 — Durcissement base de données (1 migration)
1. Auditer les ~98 fonctions `SECURITY DEFINER` et **révoquer `EXECUTE FROM PUBLIC/anon/authenticated`** sur toutes celles qui ne sont pas appelées depuis le front (garder seulement `has_role`, `log_medical_audit`, RPC réellement utilisées ; passer les autres en `SECURITY INVOKER` ou restreindre le `GRANT EXECUTE`).
2. Ajouter `SET search_path = public` (ou `pg_catalog, public`) sur la fonction restante en 0011.
3. Déplacer les 4 extensions hors de `public` (schéma `extensions`).
4. Resserrer les policies `storage.objects` des 5 buckets publics restants : autoriser `SELECT` ciblé par `owner_id`/préfixe au lieu d'un `SELECT *` (empêche le listing).

### Vague 2 — Sécurité applicative
5. Générer une vraie clé `PAYMENT_ENCRYPTION_KEY` dédiée (via `generate_secret`) et supprimer le fallback `SUPABASE_SERVICE_ROLE_KEY` dans `server-crypto.server.ts`.
6. Passer en revue les 20+ endpoints `src/routes/api/public/**` : imposer une vérif de signature HMAC / secret partagé pour chaque webhook et cron ; refuser toute mutation sans preuve d'appelant. Ajouter un test de charge unitaire par endpoint.
7. Ajouter une **table `api_key_expiry`** ou colonne `expires_at` sur `api_keys` + tâche cron de purge/notification.
8. Créer une **RPC `enforce_mfa_for_role`** appelée dans les policies/RPC sensibles (admin, doctor) — refuser l'accès si `aal < aal2`.

### Vague 3 — Politiques Auth Supabase
9. Activer **HIBP password check** via `configure_auth`.
10. Réduire la durée de session (JWT expiry ≤ 60 min) et activer rotation des refresh tokens.
11. Activer les social providers proprement (Google déjà OK, désactiver les non utilisés).
12. Vérifier que le rate limiting Supabase Auth (signup/OTP) est actif.

### Vague 4 — Hygiène & observabilité
13. Ajouter un **rate limiter simple** (table `rate_limits`) partagé par les server‑fn AI/exports (déjà en place pour `api_keys`, à généraliser).
14. Vérifier `sitemap.xml`/`robots.txt` — exclure toutes les routes sous `/_authenticated`.
15. Mettre à jour `@security-memory` : consigner ce qui est intentionnellement public (blog, storefronts, profils publics `u.$id`) et ce qui est fermé.
16. Programmer un scan périodique (Aikido/Wiz déjà connectés côté workspace) + revue mensuelle du linter.

### Livrables
- 1 migration SQL (vague 1) + fixes de code (vagues 2–4) répartis en petits PR logiques.
- Rapport `@security-memory` mis à jour.
- Nouveau scan de contrôle après chaque vague, puis `mark_as_fixed` sur les findings correspondants.

### Estimation
- Vague 1 : ~1 grosse migration (impact large mais mécanique).
- Vague 2 : audit + patches ciblés (le plus long — dépend du nombre de webhooks à durcir).
- Vagues 3 et 4 : rapide, principalement configuration.

### Ce qui n'est PAS inclus (à confirmer avant d'ajouter)
- Réécriture du modèle de rôles (déjà correct : `user_roles` + `has_role`).
- Chiffrement au repos des DICOM/labo (dépend de la conformité visée — HDS, HIPAA…).
- Pentest externe / audit tiers.

Confirmez si je démarre par la **Vague 1** (migration de durcissement DB, la plus impactante) ou si vous préférez une autre priorité.