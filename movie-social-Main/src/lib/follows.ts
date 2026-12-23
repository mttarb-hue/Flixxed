export type FollowRelation =
  | "self"
  | "friends"
  | "following"
  | "follow_back"
  | "follow"
  | "requested";

export function getFollowRelation(
  currentUserId: string | null | undefined,
  targetId: string,
  followingIds: Set<string>,
  followerIds: Set<string>,
  pendingRequestIds?: Set<string>
): FollowRelation {
  if (!currentUserId || currentUserId === targetId) return "self";
  const iFollow = followingIds.has(targetId);
  const theyFollow = followerIds.has(targetId);
  if (iFollow && theyFollow) return "friends";
  if (iFollow) return "following";
  if (pendingRequestIds?.has(targetId)) return "requested";
  if (theyFollow) return "follow_back";
  return "follow";
}

export function followButtonLabel(relation: FollowRelation) {
  if (relation === "friends") return "Friends";
  if (relation === "following") return "Following";
  if (relation === "requested") return "Requested";
  if (relation === "follow_back") return "Follow back";
  return "Follow";
}
