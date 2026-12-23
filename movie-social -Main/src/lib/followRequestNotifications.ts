import type { SupabaseClient } from "@supabase/supabase-js";
import {
  acceptFollowRequest,
  clearFollowRequestNotifications,
  declineFollowRequest,
} from "@/lib/followRequests";

export async function decideFollowRequestNotification(
  supabase: SupabaseClient,
  recipientUserId: string,
  notification: { actor_id?: string | null },
  approve: boolean
) {
  const requesterId = notification.actor_id;
  if (!requesterId) return;

  if (approve) {
    await acceptFollowRequest(supabase, requesterId);
  } else {
    await declineFollowRequest(supabase, requesterId);
  }

  try {
    await clearFollowRequestNotifications(supabase, recipientUserId, requesterId);
  } catch {
    // notification row may remain if delete is not migrated yet
  }
}