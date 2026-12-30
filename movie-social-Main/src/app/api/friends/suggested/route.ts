import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getFollowRelation } from "@/lib/follows";

const MAX_SUGGESTIONS = 8;
const CANDIDATE_WATCH_ROWS = 4000;

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ suggestions: [] });
  }

  const [{ data: mine }, { data: following }, { data: followers }, { data: pending }] = await Promise.all([
    supabase
      .from("watched")
      .select("tmdb_id, media_type, is_favourite, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(80),
    supabase.from("follows").select("following_id").eq("follower_id", user.id),
    supabase.from("follows").select("follower_id").eq("following_id", user.id),
    supabase.from("follow_requests").select("target_id").eq("requester_id", user.id),
  ]);

  const favouriteKeys = new Set<string>();
  const recentKeys = new Set<string>();
  for (const row of mine || []) {
    const key = `${row.media_type}-${row.tmdb_id}`;
    if (row.is_favourite) favouriteKeys.add(key);
    else if (recentKeys.size < 40) recentKeys.add(key);
  }

  if (favouriteKeys.size === 0 && recentKeys.size === 0) {
    return NextResponse.json({ suggestions: [] });
  }

  const allKeys = [...favouriteKeys, ...recentKeys];
  const tmdbIds = [...new Set(allKeys.map((k) => Number(k.split("-")[1])))].filter(Boolean);
  if (tmdbIds.length === 0) {
    return NextResponse.json({ suggestions: [] });
  }

  const { data: overlaps } = await supabase
    .from("watched")
    .select("user_id, tmdb_id, media_type, is_favourite")
    .in("tmdb_id", tmdbIds)
    .neq("user_id", user.id)
    .limit(CANDIDATE_WATCH_ROWS);

  const scores = new Map<string, number>();
  for (const row of overlaps || []) {
    const key = `${row.media_type}-${row.tmdb_id}`;
    const weight = row.is_favourite && favouriteKeys.has(key) ? 3 : favouriteKeys.has(key) ? 2 : recentKeys.has(key) ? 1 : 0;
    if (weight === 0) continue;
    scores.set(row.user_id, (scores.get(row.user_id) || 0) + weight);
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

  return NextResponse.json({ suggestions });
}