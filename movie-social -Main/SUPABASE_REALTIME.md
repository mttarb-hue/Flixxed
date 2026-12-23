# Set up Supabase Realtime for Flixxed DMs

Direct messages in Flixxed use **Supabase Realtime**. After you run the SQL, new messages appear in an open chat without refreshing the page.

You only need to do this once per Supabase project.

## 1. Run the database update

1. Open [https://supabase.com/dashboard](https://supabase.com/dashboard) and select this project.
2. In the left sidebar, click **SQL Editor**.
3. Click **New query**.
4. Open the file `supabase-updates.sql` from this repo, copy **all** of it, and paste it into the editor.
5. Click **Run** (or press Ctrl+Enter).
6. Confirm the result says **Success**. If a statement errors, copy the error text — most “already exists” cases are already handled, but a missing base table means you should run `supabase-schema.sql` first, then run `supabase-updates.sql` again.

This SQL also:

- Adds review replies, collections, DM request status, and private accounts
- Limits favourite watches to 3
- Turns on the Realtime publication for `messages` and `conversations`

## 2. Confirm Realtime is enabled for the project

1. In the Supabase dashboard, click **Project Settings** (gear icon) → **API** is not required here.
2. Go to **Database** → **Publications**  
   **or** use **Realtime** in the left sidebar, depending on your dashboard version.
3. Open the publication named `supabase_realtime`.
4. Make sure these tables are listed and enabled:
   - `public.messages`
   - `public.conversations`
5. If a table is missing:
   - Click the publication
   - Enable the table
   - Save

If the dashboard does not list the tables, run this in the SQL Editor. It skips any table that is already enabled:

```sql
alter table public.messages replica identity full;
alter table public.conversations replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end $$;
```

To confirm they are enabled:

```sql
select tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
  and tablename in ('messages', 'conversations');
```

If that query returns `messages` and `conversations`, Realtime is already on for those tables. The error `relation "messages" is already member of publication "supabase_realtime"` means the same thing.

## 3. Confirm Row Level Security still allows each person to read their own chats

Realtime only delivers rows the signed-in user is allowed to `SELECT`.

1. Go to **Authentication** → **Policies** (or **Database** → **Tables** → select `messages` → **RLS**).
2. Confirm RLS is **enabled** on:
   - `messages`
   - `conversations`
   - `conversation_participants`
3. Confirm these policies exist (they are created by `supabase-updates.sql`):
   - `messages_select`
   - `messages_insert`
   - `conversations_select`
   - `conversations_insert`
   - `conversations_update`
   - `cp_select`
   - `cp_insert`

If a policy is missing, re-run `supabase-updates.sql`.

## 4. Confirm the app has the project URL and anon/publishable key

Realtime uses the same public keys as the rest of the app.

1. In the project folder, open `.env.local`.
2. Check that these are set (names may vary slightly):

```
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

or:

```
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

3. Restart the Next.js dev server after any env change:

```
npm run dev
```

The browser client must use the anon/publishable key only (never `NEXT_PUBLIC_*` for the service role). For **local email signup verification**, add this server-only variable (Settings → API → service_role in Supabase):

```
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Optional: `EMAIL_VERIFICATION_SECRET` (any long random string) to salt verification codes.

Run `supabase-updates-19.sql` in the SQL editor. You can turn off **Confirm email** under Authentication → Providers → Email in Supabase so it does not send its own messages.

## 5. Test Realtime with two accounts

1. Sign in as **Account A** in a normal browser window.
2. Sign in as **Account B** in a private/incognito window.
3. From Account A, open Account B’s profile (or click them on a review) and choose **Message**.
4. Send a first message. That message is a **request**. Account B should see it under **Messages → Requests**, not in the main inbox.
5. On Account B, open the request and click **Accept**.
6. Keep Account B’s chat open. On Account A, send another message.
7. Account B should see the new message appear **without refreshing**.

If the request arrives after a refresh but live messages do not:

- Recheck step 2 (tables in `supabase_realtime`)
- Recheck step 3 (SELECT policies)
- In the browser, open DevTools → Console and look for a Realtime subscription error
- In Supabase, open **Logs** → **Realtime** and confirm the project is receiving connections

## 6. How the app uses Realtime

The Messages page:

1. Loads existing conversations and messages with a normal Supabase query.
2. Opens a Realtime channel for the selected conversation.
3. Listens for `INSERT` events on `public.messages` filtered to that conversation.
4. Appends each new row to the chat.

Requests stay pending until the recipient accepts. The sender can send the request message while it is pending. The recipient cannot reply until they accept. Declined requests cannot receive more messages.

## 7. Optional: Realtime inspector

In the dashboard, **Realtime** → **Inspector** lets you join a channel and watch events while you send a test message. Use this if the two-browser test fails and you need to see whether events are leaving the database.
