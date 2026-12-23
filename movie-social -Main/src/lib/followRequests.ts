import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyUsers } from "@/lib/notifications";
import { displayName, profileHref } from "@/lib/profile";

export async function sendFollowRequest(
  supabase: SupabaseClient,
  requesterId: string,
  targetId: string,
  requesterProfile: { display_name?: string | null; username?: string | null } | null
) {
  const { error } = await supabase.from("follow_requests").insert({
    requester_id: requesterId,
    target_id: targetId,
  });
  if (error) throw error;

  const name = requesterProfile ? displayName(requesterProfile) : "Someone";
  await notifyUsers(supabase, [
    {
      user_id: targetId,
      actor_id: requesterId,
      type: "follow_request",
      body: `${name} requested to follow you.`,
      link: profileHref({ id: requesterId, username: requesterProfile?.username }),
    },
  ]);
}

export async function cancelFollowRequest(
  supabase: SupabaseClient,
  requesterId: string,
  targetId: string
) {
  const { error } = await supabase
    .from("follow_requests")
    .delete()
    .eq("requester_id", requesterId)
    .eq("target_id", targetId);
  if (error) throw error;
}

export async function acceptFollowRequest(supabase: SupabaseClient, requesterId: string) {
  const { error } = await supabase.rpc("accept_follow_request", { p_requester: requesterId });
  if (error) throw error;
}

export async function declineFollowRequest(supabase: SupabaseClient, requesterId: string) {
  const { error } = await supabase.rpc("decline_follow_request", { p_requester: requesterId });
  if (error) throw error;
}

export async function clearFollowRequestNotifications(
  supabase: SupabaseClient,
  userId: string,
  requesterId: string
) {
  await supabase
    .from("notifications")
    .delete()
    .eq("user_id", userId)
    .eq("actor_id", requesterId)
    .eq("type", "follow_request");
}