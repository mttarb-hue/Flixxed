-- ============================================================
-- Community profile photo + admin community updates
-- Run this entire file in Supabase SQL Editor after supabase-updates-10.sql
-- Safe to re-run.
-- ============================================================

alter table public.communities
  add column if not exists avatar_url text;

drop policy if exists "communities_update" on public.communities;
create policy "communities_update" on public.communities
  for update using (public.is_community_admin(id));

-- ============================================================
-- Joined-member access (run after supabase-updates-10.sql)
-- ============================================================

create or replace function public.is_community_member(p_community_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    exists (
      select 1
      from public.communities c
      where c.id = p_community_id
        and c.created_by = auth.uid()
    ),
    false
  )
  or coalesce(
    exists (
      select 1
      from public.community_members m
      where m.community_id = p_community_id
        and m.user_id = auth.uid()
        and m.status = 'active'
    ),
    false
  );
$$;

grant execute on function public.is_community_member(uuid) to authenticated, anon;

-- Community members are visible only to the member themselves or to members/admins.
drop policy if exists "members_select" on public.community_members;
create policy "members_select" on public.community_members
  for select using (
    auth.uid() = user_id
    or public.is_community_admin(community_id)
    or public.is_community_member(community_id)
    or exists (
      select 1
      from public.communities c
      where c.id = community_members.community_id
        and coalesce(c.is_public, false) = true
    )
  );

-- Public community members are visible to everyone; private community members remain restricted.

-- Posts and live-chat messages are private to joined members.
drop policy if exists "posts_select" on public.community_posts;
create policy "posts_select" on public.community_posts
  for select using (public.is_community_member(community_id));

-- Keep inserts limited to active joined members.
drop policy if exists "posts_insert" on public.community_posts;
create policy "posts_insert" on public.community_posts
  for insert with check (
    auth.uid() = user_id
    and public.is_community_member(community_id)
  );

-- Reactions on community posts are also member-only when the table exists.
do $$
begin
  if to_regclass('public.chat_reactions') is not null then
    execute 'drop policy if exists "chat_reactions_select" on public.chat_reactions';
    execute $policy$
      create policy "chat_reactions_select" on public.chat_reactions
        for select using (
          (
            message_id is not null
            and exists (
              select 1
              from public.messages m
              join public.conversation_participants cp on cp.conversation_id = m.conversation_id
              where m.id = chat_reactions.message_id
                and cp.user_id = auth.uid()
            )
          )
          or (
            community_post_id is not null
            and exists (
              select 1
              from public.community_posts p
              where p.id = chat_reactions.community_post_id
                and public.is_community_member(p.community_id)
            )
          )
        )
    $policy$;

    execute 'drop policy if exists "chat_reactions_insert" on public.chat_reactions';
    execute $policy$
      create policy "chat_reactions_insert" on public.chat_reactions
        for insert with check (
          auth.uid() = user_id
          and (
            (
              message_id is not null
              and exists (
                select 1
                from public.messages m
                join public.conversation_participants cp on cp.conversation_id = m.conversation_id
                where m.id = chat_reactions.message_id
                  and cp.user_id = auth.uid()
                  and m.sender_id <> auth.uid()
              )
            )
            or (
              community_post_id is not null
              and exists (
                select 1
                from public.community_posts p
                where p.id = chat_reactions.community_post_id
                  and p.user_id <> auth.uid()
                  and public.is_community_member(p.community_id)
              )
            )
          )
        )
    $policy$;
  end if;
end $$;

notify pgrst, 'reload schema';