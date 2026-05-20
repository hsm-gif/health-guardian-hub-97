# Plan — Phase P2 (10 chantiers de confort, SEO & différenciation IA)

Même approche que P0/P1 : poser toute l'infrastructure (DB, server functions, routes, pages admin/UI) sans dépendre de comptes externes. Tu connecteras les secrets (IdP SAML, API Veo/Runway, etc.) une fois disponibles.

Vu le volume (10 chantiers, 30-40 sem en théorie), je propose de découper en **3 vagues** logiques pour livrer du valeur tôt et garder des PR atomiques.

---

## Vague A — Acquisition & SEO (P2-9, P2-15, P2-16)

Objectif : faire entrer du trafic organique et étendre la couverture MENA.

**P2-9 — QR code profil + JSON-LD généralisé**
- `src/components/ProfileQRCode.tsx` (qrcode.react, DL PDF carte de visite)
- `src/lib/seo-jsonld.ts` — helpers `physicianJsonLd`, `medicalClinicJsonLd`, `medicalOrgJsonLd`
- Injection dans `head()` de `clinic.$slug`, `shop.$slug`, `p.$slug`

**P2-15 — Blog SEO + FAQ + Press**
- Migration : `blog_posts` (slug, title, mdx_content, excerpt, cover, author_id, status, published_at, tags[], seo_title, seo_description)
- Server fns : `src/lib/blog.functions.ts` (list/get/publish), MDX render côté serveur
- Routes publiques : `blog.index.tsx`, `blog.$slug.tsx` (head + Article JSON-LD), `faq.tsx` (FAQPage JSON-LD), `press.tsx`, `rss.xml.ts`
- Admin : `admin.blog.tsx` (CRUD + éditeur MDX)
- Mise à jour sitemap.xml + robots.txt

**P2-16 — Auto-translate + dialectes**
- `src/lib/auto-translate.functions.ts` — Lovable AI (gemini-2.5-flash) pour traduire storefronts/blog à la volée + cache en table `translation_cache`
- Locales `ary` (darija) et `zgh` (tamazight) avec fichiers de base
- `src/lib/region.ts` — presets DZ/MA/TN (devise, format tél, adresse)

---

## Vague B — Communauté, support & comptabilité (P2-11, P2-12, P2-14, P2-17)

**P2-11 — Messagerie : PJ + groupes + E2E (squelette)**
- Migration : `message_attachments` (storage signed URL), `conversation_members` pour les groupes, `conversations.type` (`direct`/`group`/`clinic`), `messages.encrypted_payload`, `user_e2e_keys`
- Bucket Storage `message-attachments` (RLS membre conversation)
- `src/components/MessageAttachments.tsx`
- `src/lib/messaging-e2e.ts` — wrapper API Web Crypto (squelette, opt-in)

**P2-12 — Hashtags + modération IA**
- Migration : extension `social_posts.hashtags[]`, table `post_reports`, `moderation_decisions` (score, raison, modèle)
- Server fns : `src/lib/moderation-ai.functions.ts` — Lovable AI Gemini Flash, score toxicité + auto-quarantaine si > seuil
- Trigger insert → moderation async
- UI : parser `#tag` dans composer, bouton "Signaler", admin `admin.moderation.tsx`

**P2-14 — Support tickets + KPI global**
- Migration : `support_tickets` (subject, status, priority, assigned_to, sla_due_at), `ticket_messages`, vue matérialisée `kpi_daily` (MRR/ARR/DAU/WAU/churn/LTV)
- Server fns : `src/lib/support-tickets.functions.ts`, `src/lib/kpi.functions.ts` (jobs pg_cron)
- Pages : `admin.tickets.tsx`, `admin.kpi.tsx` (recharts), bouton "Support" dans header user → `support.tsx` (créer ticket)

**P2-17 — Export comptable Sage/CIEL/FEC**
- `src/lib/accounting-export.functions.ts` — générateur FEC (txt UTF-8 pipe-separated), Sage PNM, CIEL XIMPORT
- Job pg_cron mensuel + signature SHA-256
- Page `clinic.accounting-export.tsx` (sélection période, format, DL)

---

## Vague C — Différenciation IA & monétisation avancée (P2-8, P2-10, P2-13)

**P2-8 — SSO entreprise SAML**
- Page `admin.sso.tsx` (formulaire metadata_url + domaines email)
- Intégration via le tool `configure_saml_sso` (gardé pour quand tu auras les infos IdP)
- Migration : `tenant_sso_links` (tenant_id, domain, sso_provider_id), provisioning JIT (trigger sur first login)

**P2-10 — Ads : ciblage + enchères + ROI**
- Migration : `ad_targeting` (spécialité, ville, langue, age_range), `ad_bids` (campaign_id, bid_type `cpc`/`cpm`, max_bid), `ad_events` (impression/click/conversion), vue `ad_performance`
- Extension `src/lib/ads.functions.ts` : algo de sélection pondéré (CTR × bid × targeting score)
- Route `ads.analytics.tsx` (dashboard annonceur)

**P2-13 — RAG médical + vidéo (squelette)**
- Activation `vector` extension
- Migration : `medical_corpus_chunks (id, source, chunk_text, embedding vector(1536), metadata jsonb)`, table `corpus_sources` (Vidal/HAS/SFMG status)
- `src/lib/rag.functions.ts` : `ingestDocument` (chunk + embed via Lovable AI `google/gemini-embedding-001`), `ragQuery` (top-k + génération avec citations + confidence)
- Branchement dans Scribe & assistant médical (ajout citations)
- `src/lib/video-gen.functions.ts` : squelette appelant videogen tool (gardé en stub jusqu'à activation)
- Pas de seed corpus (à charger plus tard via UI admin upload PDF)

---

## Détails techniques transverses

- **Sitemap** : ajout dynamique des routes blog dans `src/routes/sitemap[.]xml.ts`
- **JSON-LD** : `head().scripts` avec `type: "application/ld+json"`
- **pgvector** : index HNSW cosine sur `medical_corpus_chunks`
- **Lovable AI** : modèles utilisés — `google/gemini-2.5-flash` (modération, traduction), `google/gemini-embedding-001` (RAG)
- **Storage RLS** : nouveau bucket privé `message-attachments` scopé par membre de conversation
- **Aucune dépendance externe payante** ajoutée — tout passe par Lovable AI ou Supabase

## Livrables

- ~8 migrations (réparties par vague)
- ~15 nouveaux fichiers `*.functions.ts`
- ~12 nouvelles routes/pages (blog, faq, press, support, admin.*)
- Mise à jour `sitemap.xml` + `robots.txt`
- Nouvelles tuiles sur `/admin` (Blog, Modération, Tickets, KPI, SSO, Ads Analytics, Export Compta)

## Hors scope (laissé pour P3 / quand secrets dispo)

- Connexion réelle Veo / Runway pour génération vidéo (stub server fn)
- Configuration IdP SAML spécifique (form prêt, à activer via tool)
- Seed initial corpus Vidal/HAS (droit d'usage à clarifier)
- libsignal-protocol réel pour E2E (Web Crypto wrapper en attendant)

## Question

Tu veux que je démarre par quelle vague ?
- **A** (SEO/acquisition — impact trafic rapide)
- **B** (communauté/support/compta — confort opérationnel)
- **C** (IA/monétisation — différenciation produit)
- **ALL** (tout enchaîner vague par vague dans cet ordre)
