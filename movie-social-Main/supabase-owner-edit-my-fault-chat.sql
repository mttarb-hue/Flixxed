-- Owner-only: edit the Nicole/Gabriel chemistry chat in the My Fault community.
-- Supabase Dashboard → SQL Editor → run each block separately (highlight + Run).

-- A) Find the message — you should get ONE row. Copy the `id` value.

select
  p.id,
  p.created_at,
  c.name as community_name,
  p.body
from public.community_posts p
join public.communities c on c.id = p.community_id
where p.title = 'chat'
  and c.name ilike '%my fault%'
  and p.body ilike '%nicole wallace%';

-- B) Edit by id (safest). Replace PASTE-UUID-HERE with the id from step A.

update public.community_posts
set
  body = 'in my opinion, i think that nicole wallace and gabriel guevaras chemistry is better as the enemies to lovers trope is a bit sharper and unfiltered. I still really like my fault london but the actors for the spanish version are also low key finer than the spanish version.',
  edited_at = now()
where id = 'PASTE-UUID-HERE'
  and title = 'chat';

-- C) Confirm — same id should show the new body and a recent edited_at.

select id, edited_at, body
from public.community_posts
where id = 'PASTE-UUID-HERE';

-- --- Alternative B (only if step A returns exactly one row and you do not want to paste id) ---

update public.community_posts p
set
  body = 'in my opinion, i think that nicole wallace and gabriel guevaras chemistry is better as the enemies to lovers trope is a bit sharper and unfiltered. I still really like my fault london but the actors for the spanish version are also low key finer than the spanish version.',
  edited_at = now()
from public.communities c
where p.community_id = c.id
  and p.title = 'chat'
  and c.name ilike '%my fault%'
  and p.body ilike '%nicole wallace%'
  and p.body ilike '%1 million times better%';