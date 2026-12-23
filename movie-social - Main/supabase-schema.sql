-- CineVault Database Schema
-- Run this in the Supabase SQL Editor (Dashboard → SQL Editor → New query)
-- After this file, also run supabase-updates.sql for replies, collections, DM requests, privacy, and Realtime.

-- 1. Profiles (extends auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique,
  display_name text,
  bio text,
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', 'New User')
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Follows
create table public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  following_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (follower_id, following_id),
  check (follower_id != following_id)
);

-- 3. Reviews (site-specific)
create table public.reviews (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  rating numeric(2,1) check (rating >= 0.5 and rating <= 5),
  body text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, tmdb_id, media_type)
);

-- 4. Watched / Recently watched
create table public.watched (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  tmdb_id integer not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  rating numeric(2,1),
  watched_at date default current_date,
  is_hidden boolean default false,  -- hide from friends
  created_at timestamptz default now(),
  unique (user_id, tmdb_id, media_type, watched_at)
);

-- 5. Communities
create table public.communities (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  description text,
  is_public boolean default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

-- 6. Community members
create table public.community_members (
  community_id uuid references public.communities(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  role text default 'member' check (role in ('owner', 'mod', 'member')),
  status text default 'active' check (status in ('active', 'pending', 'banned')),
  joined_at timestamptz default now(),
  primary key (community_id, user_id)
);

-- 7. Community posts / discussions
create table public.community_posts (
  id uuid default gen_random_uuid() primary key,
  community_id uuid references public.communities(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text,
  body text not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 8. Direct messages
create table public.conversations (
  id uuid default gen_random_uuid() primary key,
  created_at timestamptz default now()
);

create table public.conversation_participants (
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid default gen_random_uuid() primary key,
  conversation_id uuid references public.conversations(id) on delete cascade not null,
  sender_id uuid references public.profiles(id) on delete cascade not null,
  body text not null,
  created_at timestamptz default now(),
  read_at timestamptz
);

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.follows enable row level security;
alter table public.reviews enable row level security;
alter table public.watched enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_posts enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

-- Basic RLS policies (you can refine these later)

-- Profiles: public read, own write
create policy "Public profiles are viewable by everyone"
  on public.profiles for select using (true);
create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- Follows
create policy "Anyone can see follows" on public.follows for select using (true);
create policy "Users can follow/unfollow" on public.follows for all using (auth.uid() = follower_id);

-- Reviews: public read, own write
create policy "Reviews are public" on public.reviews for select using (true);
create policy "Users manage own reviews" on public.reviews for all using (auth.uid() = user_id);

grant select on public.reviews to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;

-- Watched: friends can see non-hidden, owner sees all
create policy "Owner sees all watched" on public.watched for select using (auth.uid() = user_id);
create policy "Others see non-hidden" on public.watched for select using (is_hidden = false);
create policy "Users manage own watched" on public.watched for all using (auth.uid() = user_id);

-- Communities
create policy "Public communities visible" on public.communities for select using (is_public = true or created_by = auth.uid());
create policy "Authenticated users can create" on public.communities for insert with check (auth.uid() = created_by);

-- Enable Realtime for messages (optional)
-- alter publication supabase_realtime add table public.messages;

-- Profile images use a public bucket with authenticated, per-user uploads.
insert into storage.buckets (id, name, public)
values ('Avatars', 'Avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "Users can view own avatars" on storage.objects;
drop policy if exists "Users can upload own avatars" on storage.objects;
drop policy if exists "Users can update own avatars" on storage.objects;

create policy "Users can view own avatars"
  on storage.objects for select
  using (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users can upload own avatars"
  on storage.objects for insert
  with check (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Users can update own avatars"
  on storage.objects for update
  using (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'Avatars' and (storage.foldername(name))[1] = auth.uid()::text);
