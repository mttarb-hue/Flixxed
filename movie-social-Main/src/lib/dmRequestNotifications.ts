import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyUsers } from "@/lib/notifications";
import { displayName } from "@/lib/profile";

export async function notifyDmRequest(
  supabase: SupabaseClient,
  recipientId: string,
  requesterId: string,
  requesterProfile: { display_name?: string | null; username?: string | null } | null,
  conversationId: string
) {
  const name = requesterProfile ? displayName(requesterProfile) : "Someone";
  await notifyUsers(supabase, [
    {
      user_id: recipientId,
      actor_id: requesterId,
      type: "dm_request",
      body: `${name} sent you a message request.`,
      link: `/messages?conversation=${conversationId}`,
    },
  ]);
}

export async function respondToDmRequestNotification(
  supabase: SupabaseClient,
  notification: { id?: string; link?: string | null },
  accept: boolean
) {
  const match = notification.link?.match(/conversation=([^&]+)/);
  const conversationId = match?.[1];
  if (!conversationId) return;

  await supabase
    .from("conversations")
    .update({ status: accept ? "accepted" : "declined", updated_at: new Date().toISOString() })
    .eq("id", conversationId);

  if (notification.id) {
    try {
      await supabase.from("notifications").delete().eq("id", notification.id);
    } catch {
      // delete policy may be missing on older DBs
    }
  }
}