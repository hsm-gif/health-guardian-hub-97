# Plan — Profil médecin vs profil cabinet + partage social + messagerie

## 1. Distinction des profils

**Profil médecin (personnel)** — `/u/$id` (déjà existant, à enrichir)
- Identité : nom, photo, spécialité, langues, années d'expérience, diplômes/certifications, bio
- Source : table `profiles` (déjà en place)
- URL publique partageable : `/u/{userId}`

**Profil cabinet (mini-site clinique)** — `/clinic/$slug` (déjà existant)
- Identité : nom du cabinet, logo, photos, adresse, horaires, équipements, services, équipe
- Source : table `clinics` + `clinic_services` + `clinic_members`
- URL publique partageable : `/clinic/{slug}`

**Édition** dans `/profile` :
- Onglet **« Mon profil médecin »** → édite `profiles`
- Onglet **« Mon cabinet »** → édite la clinique dont je suis owner (lien vers `/clinic/manage` pour la gestion complète)

## 2. Partage sur réseaux sociaux externes

Composant réutilisable `<ShareProfileButton kind="doctor"|"clinic" url="..." title="..." />` :
- Web Share API si dispo (mobile)
- Sinon menu : Facebook, X/Twitter, LinkedIn, WhatsApp, Telegram, Email, Copier le lien
- Métadonnées OG (`head()` du route) avec titre, description, image (avatar médecin / cover cabinet) pour un aperçu propre

Boutons ajoutés sur :
- `/u/$id` (profil médecin public)
- `/clinic/$slug` (mini-site cabinet)
- `/profile` (raccourcis « Partager mon profil » + « Partager mon cabinet »)
- `/clinic/manage` onglet Site

## 3. Messagerie interne (entre utilisateurs inscrits)

Nouveaux écrans :
- `/messages` — liste des conversations (sidebar) + thread sélectionné
- Bouton **« Envoyer un message »** sur `/u/$id` et `/clinic/$slug`
- Icône cloche/messages dans `AppHeader` avec compteur non-lus

Cible d'un message :
- **Médecin** (cible = `recipient_user_id`)
- **Cabinet** (cible = `recipient_clinic_id` → distribué à tous les membres avec rôle ≥ manager)
- Démarrage 1-1, support multi-destinataires dans la version cabinet (thread partagé entre membres)

Permissions : tout utilisateur authentifié (médecin, patient, fournisseur, laborantin) peut envoyer ; le destinataire peut bloquer (toggle dans `/profile` → « Accepter les messages »).

## Détails techniques

### Migration base de données

```sql
-- Préférences messagerie sur profiles
alter table public.profiles
  add column if not exists accept_messages boolean not null default true;

-- Conversations
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','clinic')),
  clinic_id uuid references public.clinics(id) on delete cascade,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null,
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null,
  body text not null check (length(body) between 1 and 4000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index on public.messages (conversation_id, created_at desc);
create index on public.conversation_participants (user_id);

-- RLS
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

create or replace function public.is_conversation_participant(_conv uuid, _user uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.conversation_participants
                where conversation_id=_conv and user_id=_user)
$$;

create policy "participants read conv" on public.conversations for select
  using (is_conversation_participant(id, auth.uid()));
create policy "creator inserts conv" on public.conversations for insert
  with check (created_by = auth.uid());

create policy "participants read membership" on public.conversation_participants
  for select using (is_conversation_participant(conversation_id, auth.uid()));
create policy "participants self-insert" on public.conversation_participants
  for insert with check (user_id = auth.uid()
    or is_conversation_participant(conversation_id, auth.uid()));
create policy "self update read" on public.conversation_participants
  for update using (user_id = auth.uid());

create policy "participants read msgs" on public.messages for select
  using (is_conversation_participant(conversation_id, auth.uid()));
create policy "participants send msgs" on public.messages for insert
  with check (sender_id = auth.uid()
    and is_conversation_participant(conversation_id, auth.uid()));

-- Realtime
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversations;
```

### Fichiers

**Nouveaux :**
- `src/lib/messaging.functions.ts` — `listConversations`, `openOrCreateDirect({recipientId})`, `openOrCreateClinic({clinicId})`, `sendMessage`, `markAsRead`
- `src/routes/_authenticated/messages.tsx` — UI conversations/threads
- `src/components/ShareProfileButton.tsx` — menu de partage social
- `src/components/MessageUserButton.tsx` — bouton « Envoyer un message »

**Modifiés :**
- `src/routes/u.$id.tsx` — `head()` OG enrichi, `ShareProfileButton`, `MessageUserButton`
- `src/routes/clinic.$slug.tsx` — idem
- `src/routes/_authenticated/profile.tsx` — onglets « Médecin » / « Cabinet », switch `accept_messages`, raccourcis partage
- `src/components/AppHeader.tsx` — icône messages + badge non-lus (en + de « Ma clinique » / « Social »)
- `src/integrations/supabase/types.ts` — auto-régénéré

### Realtime
Abonnement Postgres changes sur `messages` filtré par `conversation_id` pour le thread ouvert, et sur `conversation_participants` pour rafraîchir le compteur global.

## Hors scope (à confirmer)
- Notifications email/push à la réception d'un message
- Pièces jointes (la colonne `attachments` est prête, mais l'UI upload sera ajoutée plus tard)
- Modération / signalement de messages
- Messages de groupe libres (autres que conversation cabinet)

Confirmer pour lancer la migration puis l'implémentation.
