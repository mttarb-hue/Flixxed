-- ============================================================
-- Community access + private recent watches
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

alter table public.profiles
  add column if not exists recent_watches_private boolean default false;

update public.profiles
set recent_watches_private = false
where recent_watches_private is null;

drop policy if exists "watched_select" on public.watched;
create policy "watched_select" on public.watched
  for select using (
    auth.uid() = user_id
    or (
      public.can_view_user(user_id)
      and coalesce(is_hidden, false) = false
      and (
        coalesce(is_favourite, false) = true
        or not exists (
          select 1
          from public.profiles p
          where p.id = watched.user_id
            and coalesce(p.recent_watches_private, false) = true
        )
      )
    )
  );

create table if not exists public.community_admin_requests (
  id uuid default gen_random_uuid() primary key,
  community_id uuid references public.communities(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz default now(),
  unique (community_id, user_id)
);

alter table public.community_admin_requests enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_posts enable row level security;

grant select on public.communities to anon, authenticated;
grant insert, update, delete on public.communities to authenticated;

grant select on public.community_members to anon, authenticated;
grant insert, update, delete on public.community_members to authenticated;

grant select on public.community_posts to anon, authenticated;
grant insert, update, delete on public.community_posts to authenticated;

grant select, insert, update on public.community_admin_requests to authenticated;

drop policy if exists "Public communities visible" on public.communities;
drop policy if exists "Authenticated users can create" on public.communities;
drop policy if exists "communities_select" on public.communities;
drop policy if exists "communities_insert" on public.communities;
drop policy if exists "communities_update" on public.communities;
drop policy if exists "communities_delete" on public.communities;

create policy "communities_select" on public.communities
  for select using (true);
create policy "communities_insert" on public.communities
  for insert with check (auth.uid() = created_by);
create policy "communities_update" on public.communities
  for update using (auth.uid() = created_by);
create policy "communities_delete" on public.communities
  for delete using (auth.uid() = created_by);

drop policy if exists "Members visible" on public.community_members;
drop policy if exists "Users manage membership" on public.community_members;
drop policy if exists "members_select" on public.community_members;
drop policy if exists "members_insert" on public.community_members;
drop policy if exists "members_update" on public.community_members;
drop policy if exists "members_delete" on public.community_members;
drop policy if exists "cm_select" on public.community_members;
drop policy if exists "cm_insert" on public.community_members;
drop policy if exists "cm_update" on public.community_members;
drop policy if exists "cm_delete" on public.community_members;

create or replace function public.is_community_admin(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.communities c
    where c.id = p_community_id
      and c.created_by = auth.uid()
  )
  or exists (
    select 1
    from public.community_members m
    where m.community_id = p_community_id
      and m.user_id = auth.uid()
      and m.role in ('owner', 'mod')
      and m.status = 'active'
  );
$$;

grant execute on function public.is_community_admin(uuid) to authenticated, anon;

create policy "members_select" on public.community_members
  for select using (true);
create policy "members_insert" on public.community_members
  for insert with check (auth.uid() = user_id);
create policy "members_update" on public.community_members
  for update using (
    auth.uid() = user_id
    or public.is_community_admin(community_id)
  );
create policy "members_delete" on public.community_members
  for delete using (
    auth.uid() = user_id
    or public.is_community_admin(community_id)
  );

drop policy if exists "Posts are public" on public.community_posts;
drop policy if exists "Members can post" on public.community_posts;
drop policy if exists "posts_select" on public.community_posts;
drop policy if exists "posts_insert" on public.community_posts;
drop policy if exists "posts_update" on public.community_posts;
drop policy if exists "posts_delete" on public.community_posts;

create policy "posts_select" on public.community_posts
  for select using (true);
create policy "posts_insert" on public.community_posts
  for insert with check (
    auth.uid() = user_id
    and (
      public.is_community_admin(community_id)
      or exists (
        select 1
        from public.community_members m
        where m.community_id = community_posts.community_id
          and m.user_id = auth.uid()
          and m.status = 'active'
      )
      or exists (
        select 1
        from public.communities c
        where c.id = community_posts.community_id
          and c.created_by = auth.uid()
      )
    )
  );
create policy "posts_update" on public.community_posts
  for update using (auth.uid() = user_id);
create policy "posts_delete" on public.community_posts
  for delete using (
    auth.uid() = user_id
    or public.is_community_admin(community_id)
  );

drop policy if exists "admin_requests_select" on public.community_admin_requests;
drop policy if exists "admin_requests_insert" on public.community_admin_requests;
drop policy if exists "admin_requests_update" on public.community_admin_requests;

create policy "admin_requests_select" on public.community_admin_requests
  for select using (
    auth.uid() = user_id
    or public.is_community_admin(community_id)
  );
create policy "admin_requests_insert" on public.community_admin_requests
  for insert with check (auth.uid() = user_id);
create policy "admin_requests_update" on public.community_admin_requests
  for update using (public.is_community_admin(community_id));

insert into public.community_members (community_id, user_id, role, status)
select c.id, c.created_by, 'owner', 'active'
from public.communities c
where c.created_by is not null
on conflict (community_id, user_id) do update
  set role = 'owner', status = 'active';

notify pgrst, 'reload schema';
