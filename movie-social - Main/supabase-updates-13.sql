-- ============================================================
-- Unique collection items + private favourite watches
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

delete from public.collection_items a
using public.collection_items b
where a.collection_id = b.collection_id
  and a.tmdb_id = b.tmdb_id
  and a.media_type = b.media_type
  and a.created_at > b.created_at;

create unique index if not exists collection_items_unique_title_idx
  on public.collection_items (collection_id, tmdb_id, media_type);

alter table public.profiles
  add column if not exists favourite_watches_private boolean default false;

update public.profiles
set favourite_watches_private = false
where favourite_watches_private is null;

drop policy if exists "watched_select" on public.watched;
create policy "watched_select" on public.watched
  for select using (
    auth.uid() = user_id
    or (
      public.can_view_user(user_id)
      and coalesce(is_hidden, false) = false
      and (
        (
          coalesce(is_favourite, false) = true
          and not exists (
            select 1
            from public.profiles p
            where p.id = watched.user_id
              and coalesce(p.favourite_watches_private, false) = true
          )
        )
        or (
          coalesce(is_favourite, false) = false
          and not exists (
            select 1
            from public.profiles p
            where p.id = watched.user_id
              and coalesce(p.recent_watches_private, false) = true
          )
        )
      )
    )
  );

notify pgrst, 'reload schema';
