create type public.blog_reaction_kind as enum ('like','love','haha','wow','sad','angry');

create table public.blog_comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.blog_comments(id) on delete cascade,
  user_id uuid not null,
  kind public.blog_reaction_kind not null,
  created_at timestamptz not null default now(),
  unique (comment_id, user_id)
);

alter table public.blog_comment_reactions enable row level security;

create policy "reactions readable by all"
  on public.blog_comment_reactions for select using (true);

create policy "user can insert own reaction"
  on public.blog_comment_reactions for insert
  with check (auth.uid() = user_id);

create policy "user can update own reaction"
  on public.blog_comment_reactions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "user can delete own reaction"
  on public.blog_comment_reactions for delete
  using (auth.uid() = user_id);

create index blog_comment_reactions_comment_idx on public.blog_comment_reactions(comment_id);