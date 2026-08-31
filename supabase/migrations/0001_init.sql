-- Morrow cloud schema.
--
-- Scoping decision: no `workspaces` / `workspace_members` tables. Morrow's
-- product is a personal intelligence workspace, not a team tool — every
-- row is scoped directly by `user_id`, one row per owner. Introducing a
-- workspace layer with no collaboration feature to justify it would be
-- exactly the kind of premature complexity this codebase's own
-- documentation (docs/architecture.md) has consistently argued against.
-- If shared workspaces are ever built, this is the seam: add a
-- `workspace_id` column and a `workspace_members` table, then update the
-- RLS policies below to check membership instead of `auth.uid() = user_id`.
--
-- IDs: sources/commitments/chat_messages/workflows use `text` primary keys
-- matching the app's existing `createId()`-generated strings (e.g.
-- "src_..."), not `uuid`, so records migrated from a user's IndexedDB
-- workspace keep their original id instead of needing an id-remap step.

-- ============================================================================
-- profiles
-- ============================================================================

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select using (auth.uid() = id);

create policy "profiles: update own" on public.profiles
  for update using (auth.uid() = id);

-- ============================================================================
-- user_preferences
-- ============================================================================

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  onboarded boolean not null default false,
  demo_loaded boolean not null default false,
  reduce_motion boolean not null default false,
  currency text not null default 'USD',
  theme text not null default 'system',
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

create policy "preferences: owner full access" on public.user_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- sources
-- ============================================================================

create table public.sources (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  kind text not null check (kind in ('text', 'file')),
  file_name text,
  mime_type text,
  content text not null default '',
  char_count integer not null default 0,
  -- The whole SourceAnalysis object (status/summary/attentionItems/questions/
  -- model/promptVersion/analyzedAt/error). jsonb rather than a wide column
  -- set: this shape is AI-produced and evolves independently of migrations,
  -- exactly the flexible-metadata case docs/architecture.md already argued
  -- Postgres's jsonb (not a schema-per-field table) is the right tool for.
  analysis jsonb not null default '{"status":"not_analyzed"}'::jsonb,
  created_at timestamptz not null default now()
);

create index sources_user_id_idx on public.sources (user_id, created_at desc);

alter table public.sources enable row level security;

create policy "sources: owner full access" on public.sources
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- commitments
-- ============================================================================

create table public.commitments (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  source_id text not null references public.sources (id) on delete cascade,
  title text not null,
  description text,
  type text not null check (
    type in ('task', 'deadline', 'payment', 'follow_up', 'decision', 'appointment', 'renewal', 'review')
  ),
  priority text not null check (priority in ('low', 'medium', 'high')),
  due_at timestamptz,
  -- {value: number, currency: string} — the currency the SOURCE stated.
  -- Never rewritten to the user's preferred display currency; see
  -- lib/currency/format.ts and Settings for the immutability rule this
  -- column exists to preserve.
  amount jsonb,
  confidence real not null default 0.5,
  evidence jsonb not null default '[]'::jsonb,
  status text not null default 'open' check (status in ('open', 'completed', 'snoozed', 'dismissed')),
  snoozed_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index commitments_user_id_idx on public.commitments (user_id, due_at);
create index commitments_source_id_idx on public.commitments (source_id);

alter table public.commitments enable row level security;

create policy "commitments: owner full access" on public.commitments
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- chat_messages (Ask Morrow conversation — one flat thread per user,
-- matching the existing ChatMessage domain type; there is no multi-
-- conversation model in the product today)
-- ============================================================================

create table public.chat_messages (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  stopped boolean not null default false,
  "references" jsonb,
  error text,
  created_at timestamptz not null default now()
);

create index chat_messages_user_id_idx on public.chat_messages (user_id, created_at);

alter table public.chat_messages enable row level security;

create policy "chat_messages: owner full access" on public.chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- workflows (user-published only — built-in templates stay as static app
-- constants in lib/domain/workflows.ts, not database rows)
-- ============================================================================

create table public.workflows (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null,
  category text not null,
  steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.workflows enable row level security;

create policy "workflows: owner full access" on public.workflows
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================================
-- Community (MVP scope only — public posts, comments, one reaction type.
-- No follows, no DMs, no social graph; see FeatureIntegrations for the
-- explicit "not building" list this maps to).
--
-- Per spec: Community requires authentication to even read, not only to
-- post — private workspace content must never leak into a public surface,
-- and gating read access behind auth keeps that boundary simple to reason
-- about rather than relying solely on users choosing what to publish.
-- ============================================================================

create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  body text not null,
  -- Optional AI-assisted summary/insight attached at publish time. Never
  -- generated or published without the user seeing and confirming it first
  -- — enforced in the API route, not just here.
  morrow_insight text,
  status text not null default 'published' check (status in ('published', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index community_posts_created_idx on public.community_posts (created_at desc)
  where status = 'published';

alter table public.community_posts enable row level security;

create policy "community_posts: authenticated read published, or own" on public.community_posts
  for select using (
    auth.role() = 'authenticated'
    and (status = 'published' or auth.uid() = user_id)
  );

create policy "community_posts: authenticated insert own" on public.community_posts
  for insert with check (auth.uid() = user_id);

create policy "community_posts: owner update" on public.community_posts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "community_posts: owner delete" on public.community_posts
  for delete using (auth.uid() = user_id);

create table public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create index community_comments_post_idx on public.community_comments (post_id, created_at);

alter table public.community_comments enable row level security;

create policy "community_comments: authenticated read" on public.community_comments
  for select using (auth.role() = 'authenticated');

create policy "community_comments: authenticated insert own" on public.community_comments
  for insert with check (auth.uid() = user_id);

create policy "community_comments: owner delete" on public.community_comments
  for delete using (auth.uid() = user_id);

create table public.community_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, user_id)
);

alter table public.community_reactions enable row level security;

create policy "community_reactions: authenticated read" on public.community_reactions
  for select using (auth.role() = 'authenticated');

create policy "community_reactions: authenticated insert own" on public.community_reactions
  for insert with check (auth.uid() = user_id);

create policy "community_reactions: owner delete" on public.community_reactions
  for delete using (auth.uid() = user_id);

-- ============================================================================
-- New user bootstrap: create the profile + default preferences rows the
-- moment someone signs up, so the app never has to handle "authenticated
-- but no preferences row yet" as a special case.
-- ============================================================================

create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');

  insert into public.user_preferences (user_id)
  values (new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
