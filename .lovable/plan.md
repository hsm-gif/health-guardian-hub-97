
# Plan — Réseau social : feed vidéo vertical + Live streaming

Basé sur vos réponses : cadeaux gratuits (gamification), live pour médecins + utilisateurs (catégories séparées), feed alimenté par replays + uploads, livraison des deux en parallèle.

## Analyse de l'existant

- `social_posts` supporte déjà `image_url` — pas de champ vidéo.
- Aucun composant de feed vertical, ni infrastructure de live pour les usages sociaux.
- **LiveKit est déjà intégré** (`teleconsultations.functions.ts`) avec `LIVEKIT_URL/API_KEY/API_SECRET` → réutilisable tel quel pour les lives sociaux (gros gain de temps).
- `moderation_decisions` + `post_reports` déjà en place → réutilisables pour vidéos et lives.
- Storage : buckets `social-groups` publics existent, pas de bucket vidéo dédié.

## Architecture cible

```text
Feed vertical (/reels)                  Live (/live et /live/$id)
────────────────                        ─────────────────────────
short_videos ──┐                         live_streams (LiveKit room)
uploads .mp4   │  swipe vertical         ├─ live_chat_messages
replays live ──┘  (like TikTok)          ├─ live_gifts (envois)
                                         └─ live_viewers (présence)

Gamification cadeaux (pas d'argent réel)
────────────────────────────────────────
gift_catalog (rose, applaudissement, cœur, trophée, badge médical…)
user_coins (solde de coins gratuits rechargé quotidiennement + gagnés par activité)
gift_transactions (envoi → débit envoyeur / crédit streamer en "popularité")
creator_stats (total cadeaux reçus, classement)
```

## Livrables — deux vagues en parallèle

### Vague A — Feed vidéo vertical (style X/TikTok)

**Base de données** (1 migration)
- Table `short_videos` : `author_id`, `video_url`, `thumbnail_url`, `duration_seconds`, `caption`, `category` (`medical` | `social`), `visibility` (`public`/`followers`), `source_type` (`upload` | `live_replay`), `source_live_id`, compteurs (`views`, `likes`, `comments`, `shares`), `is_pinned`, `moderation_status`.
- Table `short_video_likes`, `short_video_comments` (réutilise le modèle de `blog_comments`).
- Table `short_video_views` (dedup par user+video 1×/jour pour éviter le farming).
- Vue `short_videos_feed` filtrée par visibilité + modération.
- Bucket storage privé `reels` + policies (owner write, lecture publique via URL signée courte OU public si le compte est public — aligné sur `visibility`).
- Grants + RLS sur chaque table publique (conformément aux règles du projet).

**Backend server functions** (`src/lib/reels.functions.ts`)
- `listFeed({ cursor, category })` — pagination infinite, tri par (recence × engagement), exclut déjà-vus.
- `getVideo(id)`, `likeVideo`, `unlikeVideo`, `recordView`.
- `createShortVideo` (upload) : validation Zod (durée ≤ 90s, taille ≤ 100 MB, MIME `video/mp4|webm`).
- `deleteShortVideo`.
- Extraction thumbnail : côté client via `<video>`+`canvas` avant upload (le Worker ne peut pas exécuter ffmpeg).
- Modération auto au create via `scoreToxicity` sur la caption.

**Frontend**
- Route `_authenticated/reels.tsx` : player vertical plein écran, snap-scroll (`scroll-snap-type: y mandatory`), autoplay du visible, pause sinon, préchargement N+1/N+2.
- Composant `<ReelPlayer>` : contrôles overlay (like, commenter, partager, profil auteur, follow), double-tap = like.
- Route `_authenticated/reels.upload.tsx` : upload + preview + génération thumbnail + caption + catégorie.
- Onglet "Reels" ajouté dans le header social et sur `u.$id` (profil public).

### Vague B — Live streaming + chat + cadeaux

**Base de données** (1 migration)
- Table `live_streams` : `host_id`, `title`, `category` (`medical` | `social`), `status` (`scheduled`/`live`/`ended`), `livekit_room`, `started_at`, `ended_at`, `viewer_count_peak`, `total_gifts`, `replay_video_id` (FK → `short_videos`), `visibility`, `min_role` (pour la catégorie médicale : `doctor`/`verified` requis).
- Table `live_chat_messages` : `stream_id`, `user_id`, `content`, `is_hidden` (mod), `created_at`.
- Table `live_gifts_sent` : `stream_id`, `sender_id`, `gift_id`, `qty`, `coin_cost`, `created_at`.
- Table `gift_catalog` : `code`, `label_fr/ar`, `icon_url`, `coin_cost`, `animation_type`, `is_active`.
- Table `user_coins` : `user_id`, `balance`, `daily_last_reset`, `total_earned`.
- Table `live_viewers` (présence) : `stream_id`, `user_id`, `joined_at`, `left_at`.
- Realtime activé sur `live_chat_messages` + `live_gifts_sent` (les 2 seules tables temps réel).
- **Vérification `min_role`** : trigger PL/pgSQL sur `live_streams` insert → si `category='medical'`, exige `has_role(host, 'doctor'|'clinic_admin'|'lab_technician')`.

**Backend** (`src/lib/live.functions.ts`)
- `createLiveStream({ title, category, visibility })` — check rôle si medical, crée room LiveKit, retourne host token.
- `joinLiveStream(id)` — mint viewer token LiveKit, insert `live_viewers`.
- `endLiveStream(id)` — arrête room, déclenche création replay (job async : LiveKit recording → mp4 → insert `short_videos` avec `source_type=live_replay`).
- `sendChatMessage(streamId, content)` — validation (max 300 chars), toxicité async, insert.
- `sendGift(streamId, giftCode, qty)` — débit atomique `user_coins`, insert `live_gifts_sent`, incrément `live_streams.total_gifts`.
- `claimDailyCoins()` — 100 coins gratuits/jour + bonus activité (post, comment).
- Cron `/api/public/hooks/live-recording-webhook` : webhook LiveKit egress → upload replay dans bucket `reels`.

**Frontend**
- Route `_authenticated/live.index.tsx` : liste des lives actifs, filtrage catégorie (médical/social), grille type Twitch.
- Route `_authenticated/live.$id.tsx` : lecteur LiveKit + chat temps réel (Realtime channel) + rail de cadeaux + animations Lottie/CSS pour cadeaux envoyés + compteur viewers.
- Route `_authenticated/live.new.tsx` : formulaire pré-live (titre, catégorie, visibilité) + preview caméra + bouton "Passer en live".
- Composant `<GiftPicker>` : catalogue avec coût coins, solde utilisateur affiché, animation d'envoi.
- Composant `<CoinBalance>` : header, avec CTA "Réclamer 100 coins" quotidien.
- Badge "LIVE" sur les avatars des hosts en direct dans le feed social principal.

### Vague C — Modération, sécurité, observabilité

- Étendre `post_reports` → polymorphique : `target_type` (`post` | `video` | `live` | `chat_msg`).
- Panneau admin `_authenticated/admin.moderation.tsx` étendu : onglets Vidéos, Lives, Chat.
- Rate limits par utilisateur : max 5 uploads reels/jour, 1 live simultané, 60 messages chat/min, 20 cadeaux/min.
- Audit trail dans `medical_audit_log` pour les lives medical (traçabilité conseil médical).
- Coût LiveKit : monitorer `staff_time_entries` équivalent → table `live_usage_daily` (minutes cumulées, coût estimé).

## Détails techniques

- **Player vertical** : HTML `<video>` natif + IntersectionObserver (pas de lib externe). Autoplay muted par défaut (contrainte navigateur), toggle son.
- **Upload chunked** : Supabase Storage `resumable` upload pour vidéos > 6 MB.
- **Live token** : réutilise `livekit-server-sdk` déjà installé (`teleconsultations.functions.ts`). Rooms nommées `social:{stream_id}` vs `medical:{stream_id}` pour audit clair.
- **Realtime chat** : `supabase.channel('live:{id}')` + `postgres_changes` sur `live_chat_messages` filtré par `stream_id`. Backpressure : limite 500 messages en mémoire côté client.
- **Cadeaux** : animations CSS pures (float + fade), pas de lib. Solde débité côté serveur via RPC atomique (`update user_coins set balance = balance - :cost where balance >= :cost returning *`).
- **i18n** : toutes les nouvelles UI en français + arabe (existant dans le projet).
- **SEO** : `/reels` et `/live` restent authenticated → pas d'og:image particulier. Profil public `u.$id` reçoit un compteur "X reels" et "En live".

## Ce qui n'est PAS inclus

- Monétisation réelle des cadeaux (Stripe Connect, KYC créateur) — vous avez choisi la gamification pure.
- Duo/stitch/remix vidéo (peut venir en vague D).
- Filtres/effets caméra en direct (nécessite MediaPipe/WebGL, gros chantier séparé).
- Multi-host live (co-hosting) — LiveKit le permet mais UX complexe.
- Sous-titres auto AI (peut venir plus tard via Lovable AI Gateway).

## Estimation & séquencement

- **Vague A (Reels)** : ~2 migrations, 1 server-fn module, 2 routes, 3 composants. Livrable en 1 grosse itération.
- **Vague B (Live + cadeaux)** : ~2 migrations, 1 server-fn module, 1 webhook cron, 3 routes, 4 composants. Deux itérations.
- **Vague C (Modération)** : petits patches, s'intègre en continu.

Ordre recommandé de fusion :
1. Migration DB des deux vagues (peut être un seul PR SQL cohérent).
2. Server functions reels + live en parallèle.
3. UI reels d'abord (plus rapide à valider visuellement), puis UI live.
4. Modération + rate-limits en dernier avant ouverture.

## Confirmation

Dites-moi si je démarre par la **migration DB unifiée** couvrant `short_videos`, `live_streams`, `gift_catalog` et `user_coins`, ou si vous préférez que je séquence différemment (par ex. commencer strictement par Reels avant de toucher au Live).
