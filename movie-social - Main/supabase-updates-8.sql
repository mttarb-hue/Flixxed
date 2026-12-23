-- ============================================================
-- Username login + private collections
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

create or replace function public.email_for_login(p_identifier text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  found_email text;
begin
  if p_identifier is null or length(trim(p_identifier)) = 0 then
    return null;
  end if;

  if position('@' in trim(p_identifier)) > 0 then
    return trim(p_identifier);
  end if;

  select u.email into found_email
  from public.profiles p
  join auth.users u on u.id = p.id
  where lower(p.username) = lower(trim(both '@' from trim(p_identifier)))
  limit 1;

  return found_email;
end;
$$;

grant execute on function public.email_for_login(text) to anon, authenticated;

alter table public.collections
  add column if not exists is_private boolean default false;

update public.collections
set is_private = false
where is_private is null;

drop policy if exists "collections_select" on public.collections;
create policy "collections_select" on public.collections
  for select using (
    auth.uid() = user_id
    or (
      public.can_view_user(user_id)
      and coalesce(is_private, false) = false
    )
  );

drop policy if exists "collection_items_select" on public.collection_items;
create policy "collection_items_select" on public.collection_items
  for select using (
    auth.uid() = user_id
    or exists (
      select 1
      from public.collections c
      where c.id = collection_items.collection_id
        and public.can_view_user(c.user_id)
        and coalesce(c.is_private, false) = false
    )
  );

notify pgrst, 'reload schema';
