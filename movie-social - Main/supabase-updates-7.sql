-- ============================================================
-- Mark DMs as read so unread counts and blue ticks work
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

alter table public.messages
  add column if not exists delivered_at timestamptz;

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

drop policy if exists "messages_update_read" on public.messages;
create policy "messages_update_read" on public.messages
  for update using (
    sender_id <> auth.uid()
    and exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  )
  with check (
    sender_id <> auth.uid()
  );

grant select, insert, update on public.messages to authenticated;
grant execute on function public.mark_messages_delivered() to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

notify pgrst, 'reload schema';
