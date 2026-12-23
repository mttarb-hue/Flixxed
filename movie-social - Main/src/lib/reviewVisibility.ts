import type { SupabaseClient } from "@supabase/supabase-js";

type ReviewProfile = {
  is_private?: boolean | null;
} | null;

export async function getFollowingIdSet(
  supabase: SupabaseClient,
  viewerId: string | undefined
): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const { data } = await supabase
    .from("follows")
    .select("following_id")
    .eq("follower_id", viewerId);
  return new Set((data || []).map((row: { following_id: string }) => row.following_id));
}

export function canViewUserReview(
  reviewUserId: string,
  profile: ReviewProfile,
  viewerId: string | undefined,
  followingIds: Set<string>
): boolean {
  if (!profile?.is_private) return true;
  if (!viewerId) return false;
  if (reviewUserId === viewerId) return true;
  return followingIds.has(reviewUserId);
}