import type { SupabaseClient } from "@supabase/supabase-js";

export async function notifyUsers(
  supabase: SupabaseClient,
  rows: Array<{
    user_id: string;
    actor_id?: string | null;
    type: string;
    body: string;
    link?: string | null;
    community_id?: string | null;
    review_id?: string | null;
  }>
) {
  const payload = rows.filter((row) => row.user_id && row.user_id !== row.actor_id);
  if (payload.length === 0) return;
  await supabase.from("notifications").insert(
    payload.map(({ review_id: _reviewId, ...rest }) => rest)
  );
}