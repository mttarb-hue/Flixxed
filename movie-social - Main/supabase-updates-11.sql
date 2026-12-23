-- ============================================================
-- Community chat replies, attachments, leave/admin succession, reports
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- Also run supabase-updates-10.sql first if community join/chat still fails.
-- ============================================================

alter table public.community_posts
  add column if not exists parent_id uuid references public.community_posts(id) on delete cascade;
alter table public.community_posts
  add column if not exists attachment_url text;
alter table public.community_posts
  add column if not exists attachment_name text;
alter table public.community_posts
  add column if not exists attachment_kind text;

create index if not exists community_posts_parent_id_idx
  on public.community_posts (parent_id, created_at);

create table if not exists public.community_reports (
  id uuid default gen_random_uuid() primary key,
  reporter_id uuid references public.profiles(id) on delete cascade not null,
  reported_user_id uuid references public.profiles(id) on delete set null,
  community_id uuid references public.communities(id) on delete cascade,
  post_id uuid references public.community_posts(id) on delete set null,
  kind text not null check (kind in ('chat', 'post')),
  reason text not null,
  description text not null,
  reported_username text,
  created_at timestamptz default now()
);

alter table public.community_reports enable row level security;

drop policy if exists "reports_insert" on public.community_reports;
drop policy if exists "reports_select" on public.community_reports;
create policy "reports_insert" on public.community_reports
  for insert with check (auth.uid() = reporter_id);
create policy "reports_select" on public.community_reports
  for select using (auth.uid() = reporter_id);

grant select, insert on public.community_reports to authenticated;

drop policy if exists "posts_delete" on public.community_posts;
create policy "posts_delete" on public.community_posts
  for delete using (auth.uid() = user_id);

create or replace function public.leave_community(p_community_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  leaving_role text;
  remaining_admins integer;
  successor uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  select role into leaving_role
  from public.community_members
  where community_id = p_community_id
    and user_id = auth.uid()
    and status = 'active';

  if leaving_role is null then
    if exists (
      select 1 from public.communities
      where id = p_community_id and created_by = auth.uid()
    ) then
      leaving_role := 'owner';
    else
      raise exception 'You are not in this community';
    end if;
  end if;

  delete from public.community_members
  where community_id = p_community_id
    and user_id = auth.uid();

  if leaving_role in ('owner', 'mod') then
    select count(*) into remaining_admins
    from public.community_members
    where community_id = p_community_id
      and status = 'active'
      and role in ('owner', 'mod');

    if remaining_admins = 0 then
      select user_id into successor
      from public.community_members
      where community_id = p_community_id
        and status = 'active'
      order by joined_at asc, user_id asc
      limit 1;

      if successor is not null then
        update public.community_members
        set role = 'owner'
        where community_id = p_community_id
          and user_id = successor;

        update public.communities
        set created_by = successor
        where id = p_community_id;
      end if;
    elsif exists (
      select 1 from public.communities
      where id = p_community_id and created_by = auth.uid()
    ) then
      select user_id into successor
      from public.community_members
      where community_id = p_community_id
        and status = 'active'
        and role in ('owner', 'mod')
      order by joined_at asc, user_id asc
      limit 1;

      if successor is not null then
        update public.communities
        set created_by = successor
        where id = p_community_id;
      end if;
    end if;
  end if;
end;
$$;

grant execute on function public.leave_community(uuid) to authenticated;

notify pgrst, 'reload schema';
