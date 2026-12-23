-- ============================================================
-- Delivery receipts, username login, typing-ready message updates
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

alter table public.messages
  add column if not exists delivered_at timestamptz;

update public.messages
set delivered_at = coalesce(read_at, created_at)
where delivered_at is null;

create or replace function public.mark_messages_delivered()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  update public.messages m
  set delivered_at = now()
  where m.sender_id <> auth.uid()
    and m.delivered_at is null
    and exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = m.conversation_id
        and cp.user_id = auth.uid()
    );
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;

  if not exists (
    select 1
    from public.conversation_participants
    where conversation_id = p_conversation_id
      and user_id = auth.uid()
  ) then
    raise exception 'You are not in this conversation';
  end if;

  update public.messages
  set
    delivered_at = coalesce(delivered_at, now()),
    read_at = coalesce(read_at, now())
  where conversation_id = p_conversation_id
    and sender_id <> auth.uid()
    and (read_at is null or delivered_at is null);
end;
$$;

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
  where lower(p.username) = lower(trim(p_identifier))
  limit 1;

  return found_email;
end;
$$;

grant execute on function public.mark_messages_delivered() to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.email_for_login(text) to anon, authenticated;

notify pgrst, 'reload schema';
