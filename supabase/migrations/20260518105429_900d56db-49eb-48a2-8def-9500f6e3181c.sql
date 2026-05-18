-- Messaging preferences
alter table public.profiles
  add column if not exists accept_messages boolean not null default true;

-- Conversations
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct','clinic')),
  clinic_id uuid references public.clinics(id) on delete cascade,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null,
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null,
  body text not null check (length(body) between 1 and 4000),
  attachments jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists messages_conv_created_idx on public.messages (conversation_id, created_at desc);
create index if not exists participants_user_idx on public.conversation_participants (user_id);

alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

create or replace function public.is_conversation_participant(_conv uuid, _user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(
    select 1 from public.conversation_participants
    where conversation_id = _conv and user_id = _user
  );
$$;

drop policy if exists "participants read conv" on public.conversations;
create policy "participants read conv" on public.conversations for select
  using (public.is_conversation_participant(id, auth.uid()));

drop policy if exists "creator inserts conv" on public.conversations;
create policy "creator inserts conv" on public.conversations for insert
  with check (created_by = auth.uid());

drop policy if exists "participants update conv" on public.conversations;
create policy "participants update conv" on public.conversations for update
  using (public.is_conversation_participant(id, auth.uid()));

drop policy if exists "participants read membership" on public.conversation_participants;
create policy "participants read membership" on public.conversation_participants for select
  using (public.is_conversation_participant(conversation_id, auth.uid()));

drop policy if exists "self insert participant" on public.conversation_participants;
create policy "self insert participant" on public.conversation_participants for insert
  with check (
    user_id = auth.uid()
    or exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.created_by = auth.uid()
    )
  );

drop policy if exists "self update participant" on public.conversation_participants;
create policy "self update participant" on public.conversation_participants for update
  using (user_id = auth.uid());

drop policy if exists "participants read msgs" on public.messages;
create policy "participants read msgs" on public.messages for select
  using (public.is_conversation_participant(conversation_id, auth.uid()));

drop policy if exists "participants send msgs" on public.messages;
create policy "participants send msgs" on public.messages for insert
  with check (
    sender_id = auth.uid()
    and public.is_conversation_participant(conversation_id, auth.uid())
  );

-- Bump last_message_at on new message
create or replace function public.bump_conversation_last_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
    set last_message_at = NEW.created_at
    where id = NEW.conversation_id;
  return NEW;
end;
$$;

drop trigger if exists trg_bump_conv_last on public.messages;
create trigger trg_bump_conv_last
  after insert on public.messages
  for each row execute function public.bump_conversation_last_message();

-- Realtime
alter table public.messages replica identity full;
alter table public.conversations replica identity full;
alter table public.conversation_participants replica identity full;

do $$
begin
  begin
    alter publication supabase_realtime add table public.messages;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.conversations;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.conversation_participants;
  exception when duplicate_object then null;
  end;
end$$;