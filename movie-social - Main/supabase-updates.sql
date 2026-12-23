-- ============================================================
-- Flixxed feature updates
-- Run this entire file in: Supabase Dashboard → SQL Editor → New query → Run
-- Safe to re-run. Existing data is kept.
-- ============================================================

-- ---------- Profiles: public / private ----------
alter table public.profiles
  add column if not exists is_private boolean default false;

update public.profiles set is_private = false where is_private is null;

-- ---------- Watched: favourites (max 3) ----------
alter table public.watched
  add column if not exists title text;
alter table public.watched
  add column if not exists poster_path text;
alter table public.watched
  add column if not exists is_favourite boolean default false;

create or replace function public.enforce_max_favourites()
returns trigger
language plpgsql
as $$
declare
  fav_count integer;
begin
  if coalesce(new.is_favourite, false) then
    select count(*) into fav_count
    from public.watched
    where user_id = new.user_id
      and is_favourite = true
      and id is distinct from new.id;
    if fav_count >= 3 then
      raise exception 'You can only have up to 3 favourite watches';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists watched_max_favourites on public.watched;
create trigger watched_max_favourites
  before insert or update of is_favourite on public.watched
  for each row execute procedure public.enforce_max_favourites();

-- ---------- Review replies ----------
create table if not exists public.review_replies (
  id uuid default gen_random_uuid() primary key,
  review_id uuid references public.reviews(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  body text not null,
  created_at timestamptz default now()
);

create index if not exists review_replies_review_id_idx
  on public.review_replies (review_id, created_at);

-- ---------- Collections ----------
create table if not exists public.collections (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  name text not null,
  slug text not null,
  is_default boolean default false,
  can_delete boolean default true,
  created_at timestamptz default now(),
  unique (user_id, slug)
);

create table if not exists public.collection_items (
  id uuid default gen_random_uuid() primary key,
  collection_id uuid references public.collections(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  title text,
  poster_path text,
  created_at timestamptz default now(),
  unique (collection_id, tmdb_id, media_type)
);

create or replace function public.ensure_default_collections(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.collections (user_id, name, slug, is_default, can_delete)
  values
    (p_user_id, 'Currently watching', 'currently_watching', true, false),
    (p_user_id, 'To be watched', 'to_be_watched', true, true)
  on conflict (user_id, slug) do nothing;
end;
$$;

create or replace function public.handle_new_profile_collections()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ensure_default_collections(new.id);
  return new;
end;
$$;

drop trigger if exists on_profile_created_collections on public.profiles;
create trigger on_profile_created_collections
  after insert on public.profiles
  for each row execute procedure public.handle_new_profile_collections();

-- Backfill default collections for existing users
insert into public.collections (user_id, name, slug, is_default, can_delete)
select p.id, 'Currently watching', 'currently_watching', true, false
from public.profiles p
on conflict (user_id, slug) do nothing;

insert into public.collections (user_id, name, slug, is_default, can_delete)
select p.id, 'To be watched', 'to_be_watched', true, true
from public.profiles p
on conflict (user_id, slug) do nothing;

-- Prevent deleting protected collections
create or replace function public.protect_collections()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.can_delete = false or old.slug in ('currently_watching', 'favourite', 'recent') then
      raise exception 'This collection cannot be deleted';
    end if;
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists collections_protect_delete on public.collections;
create trigger collections_protect_delete
  before delete on public.collections
  for each row execute procedure public.protect_collections();

-- ---------- Direct messages as requests ----------
create table if not exists public.conversations (
  id uuid default gen_random_uuid() primary key,
  created_at timestamptz default now()
);

alter table public.conversations
  add column if not exists status text default 'pending';
alter table public.conversations
  add column if not exists requested_by uuid references public.profiles(id) on delete set null;
alter table public.conversations
  add column if not exists updated_at timestamptz default now();

update public.conversations
set status = 'accepted'
where status is null
   or requested_by is null;

alter table public.conversations
  drop constraint if exists conversations_status_check;
alter table public.conversations
  add constraint conversations_status_check
  check (status in ('pending', 'accepted', 'declined'));

create table if not exists public.conversation_participants (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid default gen_random_uuid() primary key,
  conversation_id uuid references public.conversations(id) on delete cascade not null,
  sender_id uuid references public.profiles(id) on delete cascade not null,
  body text not null,
  created_at timestamptz default now(),
  read_at timestamptz
);

create index if not exists messages_conversation_id_idx
  on public.messages (conversation_id, created_at);

-- Helper: is the current user in this conversation?
create or replace function public.is_conversation_member(cid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_participants
    where conversation_id = cid
      and user_id = auth.uid()
  );
$$;

-- Helper: can the current user see another user's private content?
create or replace function public.can_view_user(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    target = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = target
        and coalesce(p.is_private, false) = false
    )
    or exists (
      select 1 from public.follows f
      where f.follower_id = auth.uid()
        and f.following_id = target
    );
$$;

-- ---------- Row Level Security ----------
alter table public.review_replies enable row level security;
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.follows enable row level security;
alter table public.watched enable row level security;
alter table public.reviews enable row level security;

-- Drop existing policies so this script can be re-run safely
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'review_replies',
        'collections',
        'collection_items',
        'follows',
        'watched',
        'conversations',
        'conversation_participants',
        'messages'
      )
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- Review replies
create policy "review_replies_select" on public.review_replies
  for select using (true);
create policy "review_replies_insert" on public.review_replies
  for insert with check (auth.uid() = user_id);
create policy "review_replies_delete" on public.review_replies
  for delete using (auth.uid() = user_id);

grant select on public.review_replies to anon, authenticated;
grant insert, delete on public.review_replies to authenticated;

-- Collections: owner always; others only if the account is viewable
create policy "collections_select" on public.collections
  for select using (public.can_view_user(user_id));
create policy "collections_insert" on public.collections
  for insert with check (auth.uid() = user_id);
create policy "collections_update" on public.collections
  for update using (auth.uid() = user_id);
create policy "collections_delete" on public.collections
  for delete using (auth.uid() = user_id and can_delete = true);

grant select on public.collections to anon, authenticated;
grant insert, update, delete on public.collections to authenticated;

create policy "collection_items_select" on public.collection_items
  for select using (public.can_view_user(user_id));
create policy "collection_items_insert" on public.collection_items
  for insert with check (auth.uid() = user_id);
create policy "collection_items_delete" on public.collection_items
  for delete using (auth.uid() = user_id);

grant select on public.collection_items to anon, authenticated;
grant insert, delete on public.collection_items to authenticated;

-- Watched lists follow the same privacy rule
create policy "watched_select" on public.watched
  for select using (public.can_view_user(user_id) and (is_hidden = false or auth.uid() = user_id));
create policy "watched_all" on public.watched
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select on public.watched to anon, authenticated;
grant insert, update, delete on public.watched to authenticated;

-- Follows: visible when the related profile is viewable, or you are involved
create policy "follows_select" on public.follows
  for select using (
    auth.uid() = follower_id
    or auth.uid() = following_id
    or public.can_view_user(following_id)
    or public.can_view_user(follower_id)
  );
create policy "follows_insert" on public.follows
  for insert with check (auth.uid() = follower_id);
create policy "follows_delete" on public.follows
  for delete using (auth.uid() = follower_id);

grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;

-- Conversations
create policy "conversations_select" on public.conversations
  for select using (public.is_conversation_member(id) or requested_by = auth.uid());
create policy "conversations_insert" on public.conversations
  for insert with check (auth.uid() is not null and requested_by = auth.uid());
create policy "conversations_update" on public.conversations
  for update using (public.is_conversation_member(id));

grant select, insert, update on public.conversations to authenticated;

create policy "cp_select" on public.conversation_participants
  for select using (public.is_conversation_member(conversation_id) or user_id = auth.uid());
create policy "cp_insert" on public.conversation_participants
  for insert with check (
    auth.uid() is not null
    and (
      user_id = auth.uid()
      or exists (
        select 1 from public.conversations c
        where c.id = conversation_id
          and c.requested_by = auth.uid()
      )
    )
  );

grant select, insert on public.conversation_participants to authenticated;

create policy "messages_select" on public.messages
  for select using (
    exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );
create policy "messages_insert" on public.messages
  for insert with check (
    auth.uid() = sender_id
    and exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and coalesce(c.status, 'accepted') <> 'declined'
        and (
          coalesce(c.status, 'accepted') = 'accepted'
          or c.requested_by = auth.uid()
          or c.requested_by is null
        )
    )
  );

grant select, insert on public.messages to authenticated;

-- Public avatar reads (needed so every screen can show the same picture)
insert into storage.buckets (id, name, public)
values ('Avatars', 'Avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "Users can view own avatars" on storage.objects;
drop policy if exists "Public can view avatars" on storage.objects;
drop policy if exists "Users can upload own avatars" on storage.objects;
drop policy if exists "Users can update own avatars" on storage.objects;

create policy "Public can view avatars"
  on storage.objects for select
  using (bucket_id = 'Avatars');
create policy "Users can upload own avatars"
  on storage.objects for insert
  with check (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users can update own avatars"
  on storage.objects for update
  using (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text);

grant execute on function public.is_conversation_member(uuid) to anon, authenticated;
grant execute on function public.can_view_user(uuid) to anon, authenticated;
grant execute on function public.ensure_default_collections(uuid) to authenticated;

-- ---------- Realtime ----------
alter table public.messages replica identity full;
alter table public.conversations replica identity full;

-- Add tables only when they are not already in the publication.
-- ALTER PUBLICATION ... ADD TABLE errors if the table is already a member,
-- and that error would roll back this whole script.
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;
