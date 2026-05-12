# Prompt de reconstruction complète du projet

Voici un prompt prêt à copier-coller dans une nouvelle session Lovable pour régénérer ce projet de A à Z. Il décrit la stack, les rôles, le schéma de base, les routes, les fonctionnalités et la charte UX/i18n. Adapte les sections marquées « optionnel » selon tes besoins.

---

## PROMPT À COPIER

> **Construis une plateforme médicale multi-cliniques bilingue (Arabe RTL + Français) sur la stack Lovable Cloud.**
>
> ### 1. Stack technique
> - TanStack Start v1 + React 19 + Vite 7 + TypeScript strict
> - Tailwind v4 (tokens sémantiques en `oklch` dans `src/styles.css`, jamais de couleurs en dur)
> - shadcn/ui + lucide-react
> - Lovable Cloud (Supabase) pour DB + Auth + Storage + Edge Functions
> - Lovable AI Gateway (modèle `google/gemini-2.5-flash` par défaut) pour la vérification IA des prescriptions
> - Leaflet + OpenStreetMap pour les cartes (pas de Google Maps)
> - i18n maison (`src/lib/i18n.tsx`) avec bascule AR/FR et direction RTL automatique
>
> ### 2. Rôles (table `user_roles` séparée + enum `app_role`)
> - `clinic_admin` : gère les médecins, les maladies, les tarifs, voit les audits
> - `doctor` : gère ses patients, RDV, ordonnances, paramètres de cabinet (incluant la position GPS)
> - `patient` : portail self-service (RDV, dossier, demandes de service, carte)
>
> Sécurité : helper SQL `has_role(uid, role)` en `SECURITY DEFINER`. RLS activé partout. **Jamais** de rôle stocké sur `profiles`. Pas d'inscription anonyme. Confirmation email activée. Récupération mot de passe (`/forgot-password`, `/reset-password`). Forçage `must_change_password` au premier login pour les comptes créés par l'admin.
>
> ### 3. Schéma base de données
> Tables :
> - `profiles` (id, full_name, phone, specialty, clinic_lat, clinic_lng, must_change_password, …)
> - `user_roles` (user_id, role enum)
> - `patients` (rattachés à un doctor_id, infos démographiques, allergies)
> - `medical_history`, `visits`, `prescriptions`, `medical_files` (storage signed URLs)
> - `appointments` (patient/doctor/date/status)
> - `ai_prescription_checks` (résultat IA : severity, warnings JSON, recommandations)
> - `diseases` (catalogue géré par l'admin, libellés AR + FR)
> - `pricing_rules` (service_type, base_fee, per_km, per_minute, emergency_multiplier, currency=DZD)
> - `service_requests` (patient_id, type: home_visit | sample_collection | ambulance_emergency | ambulance_regular, disease_id, reason, patient_lat/lng, target lat/lng, distance_km, estimated_price, status)
> - `admin_actions` (audit : actor_id, action, target_user_id, details JSONB)
>
> Fonctions/triggers : `has_role`, `link_patient_records_by_phone` (rattache un patient existant à son compte au signup).
>
> ### 4. Routes (file-based dans `src/routes/`)
> Publiques : `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/book/$doctorId`
> Layout `_authenticated` (redirige sinon vers `/login`) :
> - `/dashboard` (médecin : KPIs)
> - `/patients`, `/patients_/$id` (dossier patient avec onglets : Visits, Prescriptions, Files, History, AI)
> - `/appointments`
> - `/patient` (portail patient avec onglets Profil + Demandes de service + Carte)
> - `/change-password`
> - `/settings/prescription` (médecin : entête ordonnance + position GPS du cabinet sur carte)
> - `/admin/doctors`, `/admin/diseases`, `/admin/pricing`
>
> ### 5. Fonctionnalités clés
> - **Portail patient** : sélection maladie depuis catalogue (dropdown), motif optionnel libre, carte Leaflet interactive, géolocalisation navigateur, liste des médecins triés par distance (Haversine) avec affichage km, tracé en pointillés vers la cible, demandes de visite à domicile / prélèvement / ambulance urgence ou ordinaire.
> - **Tarification automatique** (`src/lib/distance.ts`) : `estimatePrice = base_fee + per_km*distance + per_minute*duration` × multiplicateur urgence, en DZD. Distance calculée par Haversine côté client + persistée dans `service_requests`.
> - **IA prescriptions** : composant `AiAnalysisPanel` qui appelle une server function utilisant le Lovable AI Gateway, retour structuré (severity / warnings / recommendations) sauvegardé dans `ai_prescription_checks`.
> - **Admin** : CRUD diseases, CRUD pricing_rules, gestion médecins (création de compte avec mot de passe temporaire, reset, désactivation, audit log).
> - **Impression ordonnance** via `PrescriptionPrintDialog` avec entête personnalisé du médecin.
>
> ### 6. UX / Design system
> - Mobile-first, responsive, RTL natif quand AR
> - Tous les composants utilisent les tokens `--primary`, `--background`, `--foreground`, `--muted`, `--accent`, `--destructive` (jamais `bg-blue-500`, `text-white`, etc.)
> - Skeleton loaders au lieu de spinners, empty states soignés
> - Toasts via `sonner`
> - SEO : `head()` par route avec title < 60 chars + meta description < 160 chars
>
> ### 7. Server functions (TanStack `createServerFn`)
> Convention : fichiers `*.functions.ts` dans `src/lib/` (pas dans `src/server/`), middleware `requireSupabaseAuth` pour tout ce qui est privé. Lecture des `process.env` **dans** `.handler()`. Validation Zod via `.inputValidator()`.
>
> ### 8. Configuration auth Cloud
> - Email + mot de passe + Google OAuth
> - Confirmation email activée
> - HIBP password check activé
> - Pas d'auto-confirm
>
> ### 9. Livraison
> Construis par lots, valide chaque lot avant le suivant :
> 1. Fondations : auth + rôles + RLS + récupération mot de passe + audit
> 2. Espace médecin (dashboard, patients, RDV, ordonnances + IA, impression)
> 3. Espace patient (dossier, RDV, fichiers signés)
> 4. Espace admin (médecins, diseases, pricing, audit)
> 5. Cartes + demandes de service + tarification distance
> 6. Polish : design tokens, RTL complet, SEO, dark mode, perf
>
> Démarre par le lot 1 et attends ma validation avant chaque lot suivant.

---

## Notes d'utilisation

- Colle ce prompt dans une **nouvelle conversation Lovable** avec Lovable Cloud activé.
- Le prompt déclenche un projet « équivalent fonctionnel », pas un clone bit-à-bit. Les IDs UUID, les libellés exacts et le contenu seed seront régénérés.
- Si tu veux préserver des données réelles (médecins, patients, ordonnances), exporte d'abord les tables depuis Lovable Cloud → Database et importe-les après reconstruction.
- Si tu veux figer la charte visuelle exacte (couleurs `oklch`, polices), ajoute une section **« Tokens exacts »** avec le contenu de `src/styles.css` actuel.

Veux-tu que je :
1. Génère ce prompt sous forme de fichier `.md` téléchargeable dans `/mnt/documents/` ?
2. Enrichisse le prompt avec les tokens exacts de `src/styles.css` et les libellés i18n complets ?
3. Ajoute une section « seed data » (maladies + règles tarifaires de démarrage) ?
