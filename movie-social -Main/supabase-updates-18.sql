-- User blocks
-- Run in Supabase SQL Editor after supabase-updates-17.sql. Safe to re-run.

create table if not exists public.blocks (
  blocker_id uuid references public.profiles(id) on delete cascade not null,
  blocked_id uuid references public.profiles(id) on delete cascade not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_no_self check (blocker_id <> blocked_id)
);

create index if not exists blocks_blocked_id_idx on public.blocks (blocked_id);

alter table public.blocks enable row level security;

drop policy if exists "blocks_select_involved" on public.blocks;
create policy "blocks_select_involved" on public.blocks
  for select using (auth.uid() = blocker_id or auth.uid() = blocked_id);

drop policy if exists "blocks_insert_self" on public.blocks;
create policy "blocks_insert_self" on public.blocks
  for insert with check (auth.uid() = blocker_id);

drop policy if exists "blocks_delete_self" on public.blocks;
create policy "blocks_delete_self" on public.blocks
  for delete using (auth.uid() = blocker_id);

grant select, insert, delete on public.blocks to authenticated;

notify pgrst, 'reload schema';