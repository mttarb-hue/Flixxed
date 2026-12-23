-- ============================================================
-- Review likes, private helpfulness votes, and ranking
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

create table if not exists public.review_likes (
  id uuid default gen_random_uuid() primary key,
  review_id uuid references public.reviews(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  created_at timestamptz default now(),
  unique (review_id, user_id)
);

create index if not exists review_likes_review_id_idx
  on public.review_likes (review_id);

create table if not exists public.review_helpfulness (
  id uuid default gen_random_uuid() primary key,
  review_id uuid references public.reviews(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  vote smallint not null check (vote in (-1, 1)),
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (review_id, user_id)
);

create index if not exists review_helpfulness_review_id_idx
  on public.review_helpfulness (review_id);

alter table public.review_likes enable row level security;
alter table public.review_helpfulness enable row level security;

drop policy if exists "review_likes_select" on public.review_likes;
drop policy if exists "review_likes_insert" on public.review_likes;
drop policy if exists "review_likes_delete" on public.review_likes;
create policy "review_likes_select" on public.review_likes
  for select using (true);
create policy "review_likes_insert" on public.review_likes
  for insert with check (auth.uid() = user_id);
create policy "review_likes_delete" on public.review_likes
  for delete using (auth.uid() = user_id);

-- Users may only read their own helpfulness vote. Totals stay private.
drop policy if exists "review_helpfulness_select" on public.review_helpfulness;
drop policy if exists "review_helpfulness_insert" on public.review_helpfulness;
drop policy if exists "review_helpfulness_update" on public.review_helpfulness;
drop policy if exists "review_helpfulness_delete" on public.review_helpfulness;
create policy "review_helpfulness_select" on public.review_helpfulness
  for select using (auth.uid() = user_id);
create policy "review_helpfulness_insert" on public.review_helpfulness
  for insert with check (auth.uid() = user_id);
create policy "review_helpfulness_update" on public.review_helpfulness
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "review_helpfulness_delete" on public.review_helpfulness
  for delete using (auth.uid() = user_id);

grant select on public.review_likes to anon, authenticated;
grant insert, delete on public.review_likes to authenticated;
grant select, insert, update, delete on public.review_helpfulness to authenticated;

-- Returns review ids in ranked order only. Scores and vote totals are never returned.
create or replace function public.get_review_rank_order(
  p_tmdb_id integer,
  p_media_type text
)
returns table (review_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select r.id
  from public.reviews r
  where r.tmdb_id = p_tmdb_id
    and r.media_type = p_media_type
  order by
    (
      coalesce((
        select sum(h.vote)
        from public.review_helpfulness h
        where h.review_id = r.id
      ), 0)
      + coalesce((
        select count(*)
        from public.review_likes l
        where l.review_id = r.id
      ), 0)
    ) desc,
    r.created_at desc;
$$;

revoke all on function public.get_review_rank_order(integer, text) from public;
grant execute on function public.get_review_rank_order(integer, text) to anon, authenticated;

notify pgrst, 'reload schema';
