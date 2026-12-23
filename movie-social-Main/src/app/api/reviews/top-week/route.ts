import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getTitle } from "@/lib/tmdb";
import { canViewUserReview, getFollowingIdSet } from "@/lib/reviewVisibility";

type ReviewRow = {
  id: string;
  user_id: string;
  tmdb_id: number;
  media_type: string;
  rating: number | null;
  body: string | null;
  created_at: string;
  profiles: {
    id: string;
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
    is_private: boolean | null;
  } | null;
};

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const followingIds = await getFollowingIdSet(supabase, user?.id);

    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const since = weekAgo.toISOString();

    const { data: rows, error } = await supabase
      .from("reviews")
      .select(
        "id, user_id, tmdb_id, media_type, rating, body, contains_spoilers, created_at, profiles:user_id(id, username, display_name, avatar_url, is_private)"
      )
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(300);

    if (error || !rows?.length) {
      return NextResponse.json({ reviews: [] });
    }

    const visible = (rows as ReviewRow[]).filter((row) =>
      canViewUserReview(row.user_id, row.profiles, user?.id, followingIds)
    );
    if (!visible.length) {
      return NextResponse.json({ reviews: [] });
    }

    const ids = visible.map((r) => r.id);

    const { data: likeRows } = await supabase
      .from("review_likes")
      .select("review_id")
      .in("review_id", ids);

    const { data: replyRows } = await supabase
      .from("review_replies")
      .select("review_id")
      .in("review_id", ids);

    const likes: Record<string, number> = {};
    const replies: Record<string, number> = {};
    (likeRows || []).forEach((row: { review_id: string }) => {
      likes[row.review_id] = (likes[row.review_id] || 0) + 1;
    });
    (replyRows || []).forEach((row: { review_id: string }) => {
      replies[row.review_id] = (replies[row.review_id] || 0) + 1;
    });

    const ranked = [...visible]
      .map((review) => ({
        review,
        likeCount: likes[review.id] || 0,
        replyCount: replies[review.id] || 0,
      }))
      .sort((a, b) => {
        if (b.likeCount !== a.likeCount) return b.likeCount - a.likeCount;
        if (b.replyCount !== a.replyCount) return b.replyCount - a.replyCount;
        return new Date(b.review.created_at).getTime() - new Date(a.review.created_at).getTime();
      })
      .slice(0, 10);

    const enrichKeys = [...new Set(ranked.map((r) => `${r.review.media_type}:${r.review.tmdb_id}`))];
    const metaCache = new Map<string, { title: string; poster_path: string | null }>();

    await Promise.all(
      enrichKeys.map(async (key) => {
        const [mediaType, id] = key.split(":");
        const type = mediaType === "tv" ? "tv" : "movie";
        try {
          const details = await getTitle(type, id);
          const title =
            type === "movie"
              ? (details as { title?: string })?.title
              : (details as { name?: string })?.name;
          metaCache.set(key, {
            title: title || `Title #${id}`,
            poster_path: (details as { poster_path?: string | null })?.poster_path ?? null,
          });
        } catch {
          metaCache.set(key, { title: `Title #${id}`, poster_path: null });
        }
      })
    );

    const reviews = ranked.map(({ review, likeCount, replyCount }) => {
      const key = `${review.media_type}:${review.tmdb_id}`;
      const mediaType = review.media_type === "tv" ? "tv" : "movie";
      const meta = metaCache.get(key) || { title: `Title #${review.tmdb_id}`, poster_path: null };
      return {
        id: review.id,
        tmdb_id: review.tmdb_id,
        media_type: mediaType,
        rating: review.rating,
        body: review.body,
        contains_spoilers: review.contains_spoilers,
        created_at: review.created_at,
        title: meta.title,
        poster_path: meta.poster_path,
        likeCount,
        replyCount,
        author: review.profiles
          ? {
              id: review.profiles.id,
              username: review.profiles.username,
              display_name: review.profiles.display_name,
              avatar_url: review.profiles.avatar_url,
            }
          : null,
      };
    });

    return NextResponse.json({ reviews });
  } catch (error) {
    console.error("Top week reviews error:", error);
    return NextResponse.json({ reviews: [] }, { status: 500 });
  }
}