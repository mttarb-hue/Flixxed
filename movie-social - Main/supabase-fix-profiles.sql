-- ============================================================
-- CRITICAL FIX: permission denied for table profiles
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Ensure table exists
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique,
  display_name text,
  bio text,
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Drop ALL existing policies on profiles
do $$ 
declare
  r record;
begin
  for r in (select policyname from pg_policies where tablename = 'profiles' and schemaname = 'public') loop
    execute format('drop policy if exists %I on public.profiles', r.policyname);
  end loop;
end $$;

-- 3. Re-enable RLS
alter table public.profiles enable row level security;

-- 4. Create clean, working policies
create policy "profiles_select_all"
  on public.profiles for select
  using (true);

create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- 5. Same for communities (permission denied was also happening there)
do $$ 
declare
  r record;
begin
  for r in (select policyname from pg_policies where tablename = 'communities' and schemaname = 'public') loop
    execute format('drop policy if exists %I on public.communities', r.policyname);
  end loop;
end $$;

alter table public.communities enable row level security;

create policy "communities_select_all"
  on public.communities for select using (true);

create policy "communities_insert_auth"
  on public.communities for insert
  with check (auth.uid() is not null);

create policy "communities_update_owner"
  on public.communities for update
  using (auth.uid() = created_by);

-- 6. Community members
do $$ 
declare
  r record;
begin
  for r in (select policyname from pg_policies where tablename = 'community_members' and schemaname = 'public') loop
    execute format('drop policy if exists %I on public.community_members', r.policyname);
  end loop;
end $$;

alter table public.community_members enable row level security;

create policy "cm_select" on public.community_members for select using (true);
create policy "cm_insert" on public.community_members for insert with check (auth.uid() is not null);
create policy "cm_update" on public.community_members for update using (true);
create policy "cm_delete" on public.community_members for delete using (true);

-- 7. Auto-create profile trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    'user_' || substr(replace(new.id::text, '-', ''), 1, 8),
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1),
      'New User'
    ),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 8. Backfill profiles for existing users
insert into public.profiles (id, username, display_name, avatar_url)
select
  u.id,
  'user_' || substr(replace(u.id::text, '-', ''), 1, 8),
  coalesce(
    u.raw_user_meta_data->>'full_name',
    u.raw_user_meta_data->>'name',
    split_part(u.email, '@', 1),
    'New User'
  ),
  u.raw_user_meta_data->>'avatar_url'
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
