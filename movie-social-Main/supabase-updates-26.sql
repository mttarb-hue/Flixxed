-- ============================================================
-- Flixxed update 26: compulsory "Likes" collection
-- Run this file in Supabase SQL Editor.
-- Safe to re-run.
-- ============================================================

insert into public.collections (user_id, name, slug, is_default, can_delete)
select p.id, 'Likes', 'likes', true, false
from public.profiles p
on conflict (user_id, slug) do update
  set can_delete = false,
      is_default = true,
      name = excluded.name;

create or replace function public.ensure_default_collections(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.collections (user_id, name, slug, is_default, can_delete)
  values
    (p_user_id, 'Currently watching', 'currently_watching', true, false),
    (p_user_id, 'To be watched', 'to_be_watched', true, true),
    (p_user_id, 'Likes', 'likes', true, false)
  on conflict (user_id, slug) do nothing;
end;
$$;

create or replace function public.protect_collections()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.can_delete = false or old.slug in ('currently_watching', 'favourite', 'recent', 'likes') then
      raise exception 'This collection cannot be deleted';
    end if;
    return old;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';