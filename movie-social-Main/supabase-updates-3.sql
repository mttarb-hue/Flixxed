-- ============================================================
-- Fix: new row violates row-level security policy for table "messages"
-- Run this entire file in Supabase SQL Editor. Safe to re-run.
-- ============================================================

-- Older chats may have been left as pending with no requester.
update public.conversations
set status = 'accepted'
where requested_by is null
   or status is null;

-- Helper that does not depend on nested RLS checks
create or replace function public.can_insert_message(cid uuid, sid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    sid = auth.uid()
    and exists (
      select 1
      from public.conversation_participants
      where conversation_id = cid
        and user_id = auth.uid()
    )
    and exists (
      select 1
      from public.conversations c
      where c.id = cid
        and coalesce(c.status, 'accepted') <> 'declined'
        and (
          coalesce(c.status, 'accepted') = 'accepted'
          or c.requested_by = auth.uid()
          or c.requested_by is null
        )
    );
$$;

grant execute on function public.can_insert_message(uuid, uuid) to authenticated;
grant execute on function public.is_conversation_member(uuid) to anon, authenticated;

alter table public.messages enable row level security;

drop policy if exists "messages_insert" on public.messages;
drop policy if exists "messages_select" on public.messages;

create policy "messages_select" on public.messages
  for select using (
    exists (
      select 1
      from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );

create policy "messages_insert" on public.messages
  for insert with check (public.can_insert_message(conversation_id, sender_id));

grant select, insert on public.messages to authenticated;
