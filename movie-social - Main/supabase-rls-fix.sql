-- ============================================================
-- FIX: Permission denied + Profile not found
-- Run this entire block in Supabase SQL Editor
-- ============================================================

-- Make sure tables exist
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique,
  display_name text,
  bio text,
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.communities (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  description text,
  is_public boolean default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.community_members (
  community_id uuid references public.communities(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  role text default 'member' check (role in ('owner', 'mod', 'member')),
  status text default 'active' check (status in ('active', 'pending', 'banned')),
  joined_at timestamptz default now(),
  primary key (community_id, user_id)
);

create table if not exists public.follows (
  follower_id uuid references public.profiles(id) on delete cascade,
  following_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  primary key (follower_id, following_id)
);

create table if not exists public.reviews (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  tmdb_id integer not null,
  media_type text not null,
  rating numeric(3,2),
  body text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id, tmdb_id, media_type)
);

create table if not exists public.watched (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  tmdb_id integer not null,
  media_type text not null,
  rating numeric(3,2),
  title text,
  poster_path text,
  is_favourite boolean default false,
  is_hidden boolean default false,
  created_at timestamptz default now()
);

create table if not exists public.community_posts (
  id uuid default gen_random_uuid() primary key,
  community_id uuid references public.communities(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  title text,
  body text not null,
  created_at timestamptz default now()
);

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.follows enable row level security;
alter table public.reviews enable row level security;
alter table public.watched enable row level security;
alter table public.community_posts enable row level security;

-- ========== PROFILES ==========
drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Enable insert for authenticated users only" on public.profiles;
drop policy if exists "Enable read access for all users" on public.profiles;

create policy "profiles_select" on public.profiles for select using (true);
create policy "profiles_insert" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update" on public.profiles for update using (auth.uid() = id);

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- ========== COMMUNITIES ==========
drop policy if exists "Public communities visible" on public.communities;
drop policy if exists "Authenticated users can create" on public.communities;
drop policy if exists "communities_select" on public.communities;
drop policy if exists "communities_insert" on public.communities;
drop policy if exists "communities_update" on public.communities;

create policy "communities_select" on public.communities for select using (true);
create policy "communities_insert" on public.communities for insert with check (auth.uid() IS NOT NULL);
create policy "communities_update" on public.communities for update using (auth.uid() = created_by);

-- ========== COMMUNITY MEMBERS ==========
drop policy if exists "Members visible" on public.community_members;
drop policy if exists "Users manage membership" on public.community_members;

create policy "members_select" on public.community_members for select using (true);
create policy "members_insert" on public.community_members for insert with check (auth.uid() IS NOT NULL);
create policy "members_update" on public.community_members for update using (true);
create policy "members_delete" on public.community_members for delete using (true);

-- ========== FOLLOWS ==========
drop policy if exists "Anyone can see follows" on public.follows;
drop policy if exists "Users can follow/unfollow" on public.follows;

create policy "follows_select" on public.follows for select using (true);
create policy "follows_all" on public.follows for all using (auth.uid() = follower_id);

-- ========== REVIEWS ==========
drop policy if exists "Reviews are public" on public.reviews;
drop policy if exists "Users manage own reviews" on public.reviews;

create policy "reviews_select" on public.reviews for select using (true);
create policy "reviews_all" on public.reviews for all using (auth.uid() = user_id);

grant select on public.reviews to anon, authenticated;
grant insert, update, delete on public.reviews to authenticated;

-- ========== WATCHED ==========
drop policy if exists "Owner sees all watched" on public.watched;
drop policy if exists "Others see non-hidden" on public.watched;
drop policy if exists "Users manage own watched" on public.watched;

create policy "watched_select" on public.watched for select using (true);
create policy "watched_all" on public.watched for all using (auth.uid() = user_id);

-- ========== POSTS ==========
drop policy if exists "Posts are public" on public.community_posts;
drop policy if exists "Members can post" on public.community_posts;

create policy "posts_select" on public.community_posts for select using (true);
create policy "posts_insert" on public.community_posts for insert with check (auth.uid() = user_id);

-- Trigger to auto-create profile
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    'user_' || substr(replace(new.id::text, '-', ''), 1, 8),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1), 'New User'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Also create profile for any existing users who don't have one yet
insert into public.profiles (id, username, display_name)
select 
  id, 
  'user_' || substr(replace(id::text, '-', ''), 1, 8),
  coalesce(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', split_part(email, '@', 1), 'New User')
from auth.users
where id not in (select id from public.profiles)
on conflict (id) do nothing;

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
