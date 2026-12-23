-- ============================================================
-- Flixxed updates: communities titles, admin requests, notifications
-- Run this entire file in Supabase SQL Editor after supabase-updates.sql
-- Safe to re-run.
-- ============================================================

alter table public.communities
  add column if not exists tmdb_id integer;
alter table public.communities
  add column if not exists media_type text;
alter table public.communities
  add column if not exists title_name text;

create table if not exists public.community_admin_requests (
  id uuid default gen_random_uuid() primary key,
  community_id uuid references public.communities(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz default now(),
  unique (community_id, user_id)
);

create table if not exists public.notifications (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  actor_id uuid references public.profiles(id) on delete set null,
  community_id uuid references public.communities(id) on delete cascade,
  type text not null,
  body text not null,
  link text,
  read_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists notifications_user_id_idx
  on public.notifications (user_id, created_at desc);

-- Creators should always be members and admins
insert into public.community_members (community_id, user_id, role, status)
select c.id, c.created_by, 'owner', 'active'
from public.communities c
where c.created_by is not null
on conflict (community_id, user_id) do update
  set role = 'owner', status = 'active';

alter table public.community_admin_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.community_members enable row level security;
alter table public.communities enable row level security;

do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('community_admin_requests', 'notifications')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

create policy "admin_requests_select" on public.community_admin_requests
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.community_members m
      where m.community_id = community_admin_requests.community_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'mod')
        and m.status = 'active'
    )
  );
create policy "admin_requests_insert" on public.community_admin_requests
  for insert with check (auth.uid() = user_id);
create policy "admin_requests_update" on public.community_admin_requests
  for update using (
    exists (
      select 1 from public.community_members m
      where m.community_id = community_admin_requests.community_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'mod')
        and m.status = 'active'
    )
  );

grant select, insert, update on public.community_admin_requests to authenticated;

create policy "notifications_select" on public.notifications
  for select using (auth.uid() = user_id);
create policy "notifications_insert" on public.notifications
  for insert with check (auth.uid() is not null);
create policy "notifications_update" on public.notifications
  for update using (auth.uid() = user_id);

grant select, insert, update on public.notifications to authenticated;

-- Members can update roles when an admin promotes someone
drop policy if exists "members_update" on public.community_members;
drop policy if exists "cm_update" on public.community_members;
create policy "members_update" on public.community_members
  for update using (
    auth.uid() = user_id
    or exists (
      select 1 from public.community_members m
      where m.community_id = community_members.community_id
        and m.user_id = auth.uid()
        and m.role in ('owner', 'mod')
        and m.status = 'active'
    )
  );
