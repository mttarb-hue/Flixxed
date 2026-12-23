-- Follow requests for private accounts (must approve before a follow is created).

create table if not exists public.follow_requests (
  requester_id uuid references public.profiles(id) on delete cascade not null,
  target_id uuid references public.profiles(id) on delete cascade not null,
  created_at timestamptz not null default now(),
  primary key (requester_id, target_id),
  check (requester_id <> target_id)
);

create index if not exists follow_requests_target_id_idx
  on public.follow_requests (target_id, created_at desc);

alter table public.follow_requests enable row level security;

drop policy if exists "follow_requests_select" on public.follow_requests;
drop policy if exists "follow_requests_insert" on public.follow_requests;
drop policy if exists "follow_requests_delete" on public.follow_requests;

create policy "follow_requests_select" on public.follow_requests
  for select using (auth.uid() = requester_id or auth.uid() = target_id);

create policy "follow_requests_insert" on public.follow_requests
  for insert with check (
    auth.uid() = requester_id
    and exists (
      select 1 from public.profiles p
      where p.id = target_id
        and coalesce(p.is_private, false) = true
    )
  );

create policy "follow_requests_delete" on public.follow_requests
  for delete using (auth.uid() = requester_id or auth.uid() = target_id);

grant select, insert, delete on public.follow_requests to authenticated;

-- Block instant follows of private accounts (requests + accept RPC still work).
drop policy if exists "follows_insert" on public.follows;
create policy "follows_insert" on public.follows
  for insert with check (
    auth.uid() = follower_id
    and not coalesce(
      (select p.is_private from public.profiles p where p.id = following_id),
      false
    )
  );

create or replace function public.accept_follow_request(p_requester uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (
    select 1 from public.follow_requests fr
    where fr.requester_id = p_requester
      and fr.target_id = auth.uid()
  ) then
    raise exception 'Follow request not found';
  end if;

  insert into public.follows (follower_id, following_id)
  values (p_requester, auth.uid())
  on conflict do nothing;

  delete from public.follow_requests
  where requester_id = p_requester
    and target_id = auth.uid();
end;
$$;

create or replace function public.decline_follow_request(p_requester uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  delete from public.follow_requests
  where requester_id = p_requester
    and target_id = auth.uid();
end;
$$;

grant execute on function public.accept_follow_request(uuid) to authenticated;
grant execute on function public.decline_follow_request(uuid) to authenticated;

-- Optional: lets the app remove follow-request notifications after accept/decline.
-- Safe if you have not run supabase-updates-2.sql yet (notifications table).
do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'notifications'
  ) then
    execute 'drop policy if exists notifications_delete on public.notifications';
    execute $policy$
      create policy notifications_delete on public.notifications
        for delete using (auth.uid() = user_id)
    $policy$;
    execute 'grant delete on public.notifications to authenticated';
  end if;
end $$;