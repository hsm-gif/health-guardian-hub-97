
# Plan — Quotas IA & Plans d'abonnement

## Objectif

Contrôler la consommation IA (images, vidéos, texte/tokens) par utilisateur via un système de plans inspiré des leaders du marché (OpenAI ChatGPT Free/Plus/Pro, Midjourney Basic/Standard/Pro/Mega, Runway Standard/Pro/Unlimited, Anthropic Claude Free/Pro/Max, Leonardo Apprentice/Artisan/Maestro).

## Étude de marché (référence)

| Plateforme | Free | Mid | Top |
|---|---|---|---|
| ChatGPT | limite messages GPT-5 | Plus ~$20 (limites élargies) | Pro ~$200 (quasi-illimité) |
| Midjourney | — | Basic $10 (200 img), Standard $30 (15h fast + relax illimité) | Pro $60, Mega $120 |
| Runway | 125 crédits one-shot | Standard $15 (625 cr/mois) | Unlimited $95 (illimité relax) |
| Claude | limites msg | Pro $20 (5×) | Max $100-$200 (20×) |
| Leonardo | 150 tokens/jour | $10-$24/mois | $48/mois |

**Modèle retenu** : crédits mensuels + compteurs par type (texte tokens, image count, vidéo secondes), reset mensuel, mode "relax/queue" optionnel pour Max.

## 1. Plans proposés

| Plan | Prix/mois | Tokens texte | Images IA | Vidéos IA | Storefronts | Modèles dispo |
|---|---|---|---|---|---|---|
| **Free** | 0 DZD | 20 000 | 10 | 0 | 1 | Gemini Flash Lite uniquement |
| **Pro** | 2 500 DZD | 500 000 | 200 | 30 sec | 10 | + Gemini Pro, GPT-5 mini |
| **Max** | 8 000 DZD | Illimité (fair-use 5M) | Illimité (fair-use 2000) | 10 min | Illimité | Tous (GPT-5, Gemini 3 Pro, image preview) |

Paiement : réutilise pattern existant (virement bancaire avec preuve + sur place) ; Stripe activable plus tard.

## 2. Modèle de données

### Table `subscription_plans` (gérée par admin)
```
id, code (free|pro|max), name, name_ar, price_cents, currency,
text_tokens_monthly (null=illimité), image_count_monthly, video_seconds_monthly,
max_storefronts, allowed_models (text[]), features (jsonb),
active, sort_order
```

### Table `user_subscriptions`
```
id, user_id (unique), plan_code, status (active|past_due|cancelled|trialing),
current_period_start, current_period_end, cancel_at_period_end,
payment_method, last_payment_proof_url
```
Trigger : à la création d'un profil → INSERT auto plan `free`.

### Table `ai_usage_counters` (compteur courant du cycle)
```
id, user_id, period_start, period_end,
text_tokens_used, image_count_used, video_seconds_used,
PRIMARY KEY (user_id, period_start)
```

### Table `ai_usage_logs` (audit détaillé)
```
id, user_id, feature (storefront_copy|storefront_image|prescription_ai|...),
model, tokens_in, tokens_out, image_count, video_seconds,
cost_estimate_cents, created_at, metadata (jsonb)
```

### Table `subscription_payments`
```
id, user_id, plan_code, amount_cents, currency,
payment_method, proof_url, status (pending|approved|rejected),
reviewed_by, period_granted_start, period_granted_end
```

### Table `platform_ai_settings` (admin) — déjà partiellement géré via secrets
```
id, provider (lovable|openai|gemini), model_code,
input_cost_per_1k_cents, output_cost_per_1k_cents,
image_cost_cents, video_cost_per_sec_cents,
active, default_for_plan (free|pro|max)
```

RLS : user voit son propre abonnement/usage ; admin gère plans + settings + paiements.

## 3. Server Functions

`src/lib/subscriptions.functions.ts` :
- `getMyPlan()` → plan + usage courant + % restant
- `requestPlanUpgrade({ planCode, paymentMethod, proofUrl })` → crée `subscription_payments` pending
- `cancelSubscription()` → flag cancel_at_period_end
- `adminApprovePayment(id)` → met à jour `user_subscriptions`, étend période
- `adminListPayments(filters)`
- `adminUpsertPlan(plan)` / `adminUpsertAiSetting(setting)`

`src/lib/ai-quota.ts` (helper serveur, pas un serverFn) :
- `assertQuota(userId, { tokens?, images?, videoSec? })` → throw 402-like si dépassé
- `recordUsage(userId, payload)` → INSERT log + UPDATE counter atomic
- `getAllowedModels(userId)` → liste selon plan
- Reset auto si `period_end < now()` (lazy reset à chaque check)

**Intégration dans serverFns existantes** : chaque appel IA (`generateCopy`, `enhanceProductImage`, `ai-prescription`, futurs vidéos) :
```ts
await assertQuota(userId, { images: 3 });
const model = await pickModel(userId, 'image');
// ... appel IA ...
await recordUsage(userId, { feature, model, image_count: 3, cost_estimate_cents });
```

## 4. UI utilisateur

### `/billing` (nouvelle route `_authenticated/billing.tsx`)
- Card "Mon plan actuel" : nom, prochain renouvellement, bouton "Changer de plan"
- 3 cards comparatives Free / Pro / Max avec features et CTA "Passer à Pro/Max"
- Barres de progression : Texte (X/Y tokens), Images (X/Y), Vidéos (X/Y sec) — composant `<QuotaBar>` (Progress de shadcn)
- Historique paiements + statut (pending/approved/rejected)

### Dialogue d'upgrade
- Choix méthode paiement (virement / sur place)
- Upload preuve de virement → bucket `subscription-proofs` (privé)
- Toast "En attente de validation admin"

### Lien dans `/profile`
- Bouton "Mon abonnement & quotas" → `/billing` (FR/AR)
- Badge plan actuel à côté du nom

### Garde-fou global
- Composant `<QuotaGuard feature="image">` qui désactive le bouton "Générer" + tooltip "Quota atteint, passer à Pro"
- Toast d'erreur 402 → CTA "Voir les plans"

## 5. UI Admin

### `/admin/plans` (nouvelle route)
- CRUD `subscription_plans` (prix, quotas, modèles autorisés)
- Toggle actif

### `/admin/ai-settings` (nouvelle route)
- CRUD `platform_ai_settings` : modèles disponibles, coûts, modèle par défaut par plan
- Lecture de la consommation globale (graphique par jour/feature)

### `/admin/subscriptions` (nouvelle route)
- Liste paiements en attente → Approve/Reject + extension période
- Liste abonnements actifs, recherche par user, override manuel (offrir Pro gratuit)
- Stats : MRR estimé, répartition Free/Pro/Max

## 6. Sélection automatique du modèle

`pickModel(userId, kind: 'text'|'image'|'video')` :
- Lit `allowed_models` du plan
- Lit `default_for_plan` dans `platform_ai_settings`
- Retourne le meilleur modèle autorisé (ex: Free → `gemini-2.5-flash-lite`, Pro → `gemini-3-flash-preview`, Max → `gemini-3.1-pro-preview` / `gpt-5`)
- Permet à l'admin de basculer un modèle sans redéploiement

## 7. Ordre d'exécution

1. **Migration** : tables `subscription_plans`, `user_subscriptions`, `ai_usage_counters`, `ai_usage_logs`, `subscription_payments`, `platform_ai_settings`, bucket `subscription-proofs`, RLS, trigger auto-free.
2. **Seed** : 3 plans (free, pro, max) + 4-5 settings IA initiaux.
3. **Helper `ai-quota.ts`** + `subscriptions.functions.ts`.
4. **Intégration quotas** dans `storefronts.functions.ts` (generateCopy, enhanceProductImage) et `ai-prescription.functions.ts`.
5. **Route `/billing`** + composants `QuotaBar`, `PlanCard`, `UpgradeDialog`.
6. **Lien dans `/profile`** (FR/AR) + badge plan.
7. **Routes admin** `/admin/plans`, `/admin/ai-settings`, `/admin/subscriptions`.
8. **i18n** : clés FR/AR pour billing, quotas, plans.
9. **QuotaGuard** appliqué aux boutons IA existants.

## 8. Points à confirmer

- **Prix DZD proposés** (2 500 / 8 000) ou autres montants ?
- **Activer Stripe maintenant** ou rester sur virement+sur-place (cohérent avec storefronts) ?
- **Quotas suggérés** dans le tableau §1 OK ou à ajuster ?
- **Reset des compteurs** : strict mensuel (date d'abonnement) ou calendaire (1er du mois) ?

