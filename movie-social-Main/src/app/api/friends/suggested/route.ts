import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LIKES_COLLECTION_SLUG } from "@/lib/collections";
import { getFollowRelation } from "@/lib/follows";

const MAX_SUGGESTIONS = 8;
const CANDIDATE_ROWS = 5000;

function titleKey(mediaType: string, tmdbId: number) {
  return `${mediaType}-${tmdbId}`;
}

function weightForKey(
  key: string,
  favouriteKeys: Set<string>,
  likesKeys: Set<string>,
  recentKeys: Set<string>,
  otherCollectionKeys: Set<string>
) {
  if (favouriteKeys.has(key)) return 3;
  if (likesKeys.has(key)) return 2;
  if (recentKeys.has(key)) return 1;
  if (otherCollectionKeys.has(key)) return 1;
  return 0;
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ suggestions: [] });
  }

  const [{ data: mine }, { data: myCollectionItems }, { data: myCols }, { data: following }, { data: followers }, { data: pending }] =
    await Promise.all([
      supabase
        .from("watched")
        .select("tmdb_id, media_type, is_favourite, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(120),
      supabase.from("collection_items").select("tmdb_id, media_type, collection_id").eq("user_id", user.id),
      supabase.from("collections").select("id, slug").eq("user_id", user.id),
      supabase.from("follows").select("following_id").eq("follower_id", user.id),
      supabase.from("follows").select("follower_id").eq("following_id", user.id),
      supabase.from("follow_requests").select("target_id").eq("requester_id", user.id),
    ]);

  const myLikesCollectionId = (myCols || []).find((c) => c.slug === LIKES_COLLECTION_SLUG)?.id;

  const favouriteKeys = new Set<string>();
  const recentKeys = new Set<string>();
  for (const row of mine || []) {
    const key = titleKey(row.media_type, row.tmdb_id);
    if (row.is_favourite) favouriteKeys.add(key);
    else recentKeys.add(key);
  }

  const likesKeys = new Set<string>();
  const otherCollectionKeys = new Set<string>();
  for (const row of myCollectionItems || []) {
    const key = titleKey(row.media_type, row.tmdb_id);
    if (myLikesCollectionId && row.collection_id === myLikesCollectionId) likesKeys.add(key);
    else otherCollectionKeys.add(key);
  }

  const allMyKeys = new Set<string>([
    ...favouriteKeys,
    ...recentKeys,
    ...likesKeys,
    ...otherCollectionKeys,
  ]);

  if (allMyKeys.size === 0) {
    return NextResponse.json({ suggestions: [] });
  }

  const tmdbIds = [...new Set([...allMyKeys].map((k) => Number(k.split("-")[1])))].filter(Boolean);

  const [{ data: overlapWatched }, { data: overlapItems }] = await Promise.all([
    supabase
      .from("watched")
      .select("user_id, tmdb_id, media_type, is_favourite")
      .in("tmdb_id", tmdbIds)
      .neq("user_id", user.id)
      .limit(CANDIDATE_ROWS),
    supabase
      .from("collection_items")
      .select("user_id, tmdb_id, media_type")
      .in("tmdb_id", tmdbIds)
      .neq("user_id", user.id)
      .limit(CANDIDATE_ROWS),
  ]);

  const scores = new Map<string, number>();
  const counted = new Map<string, Set<string>>();

  function addOverlap(userId: string, mediaType: string, tmdbId: number) {
    const key = titleKey(mediaType, tmdbId);
    const w = weightForKey(key, favouriteKeys, likesKeys, recentKeys, otherCollectionKeys);
    if (w === 0) return;

    let seen = counted.get(userId);
    if (!seen) {
      seen = new Set();
      counted.set(userId, seen);
    }
    if (seen.has(key)) return;
    seen.add(key);
    scores.set(userId, (scores.get(userId) || 0) + 1);
  }

  for (const row of overlapWatched || []) {
    addOverlap(row.user_id, row.media_type, row.tmdb_id);
  }
  for (const row of overlapItems || []) {
    addOverlap(row.user_id, row.media_type, row.tmdb_id);
  }

  const followingIds = new Set((following || []).map((r) => r.following_id));
  const followerIds = new Set((followers || []).map((r) => r.follower_id));
  const pendingIds = new Set((pending || []).map((r) => r.target_id));

  const ranked = [...scores.entries()]
    .filter(([id]) => !followingIds.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_SUGGESTIONS);

  if (ranked.length === 0) {
    return NextResponse.json({ suggestions: [] });
  }

  const profileIds = ranked.map(([id]) => id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, username, display_name, avatar_url, is_private")
    .in("id", profileIds);

  const profileById = new Map((profiles || []).map((p) => [p.id, p]));

  const suggestions = ranked
    .map(([id, score]) => {
      const profile = profileById.get(id);
      if (!profile) return null;
      return {
        ...profile,
        score,
        relation: getFollowRelation(user.id, id, followingIds, followerIds, pendingIds),
      };
    })
    .filter(Boolean);

  return NextResponse.json({ suggestions: suggestions });
}