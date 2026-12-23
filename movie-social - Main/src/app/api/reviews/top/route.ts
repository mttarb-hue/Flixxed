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
    username: string | null;
    display_name: string | null;
    avatar_url: string | null;
    is_private?: boolean | null;
  } | null;
};

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const followingIds = await getFollowingIdSet(supabase, user?.id);

    const { data: reviews, error } = await supabase
      .from("reviews")
      .select(
        "id, user_id, tmdb_id, media_type, rating, body, contains_spoilers, created_at, profiles:user_id(username, display_name, avatar_url, is_private)"
      )
      .order("created_at", { ascending: false })
      .limit(250);

    if (error || !reviews?.length) {
      return NextResponse.json({ reviews: [] });
    }

    const visible = (reviews as ReviewRow[]).filter((row) =>
      canViewUserReview(row.user_id, row.profiles, user?.id, followingIds)
    );
    if (!visible.length) {
      return NextResponse.json({ reviews: [] });
    }

    const reviewIds = visible.map((r) => r.id);

    const { data: likeRows } = await supabase
      .from("review_likes")
      .select("review_id")
      .in("review_id", reviewIds);

    const { data: replyRows, error: repliesError } = await supabase
      .from("review_replies")
      .select("review_id")
      .in("review_id", reviewIds);
    if (repliesError) {
      console.warn("review_replies unavailable for top reviews:", repliesError.message);
    }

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
      .slice(0, 3);

    const enriched = await Promise.all(
      ranked.map(async ({ review, likeCount, replyCount }) => {
        const mediaType = review.media_type === "tv" ? "tv" : "movie";
        const details = await getTitle(mediaType, String(review.tmdb_id));
        const title =
          mediaType === "movie"
            ? (details as { title?: string })?.title
            : (details as { name?: string })?.name;
        const posterPath = (details as { poster_path?: string | null })?.poster_path ?? null;

        return {
          id: review.id,
          tmdb_id: review.tmdb_id,
          media_type: mediaType,
          title: title || `Title #${review.tmdb_id}`,
          poster_path: posterPath,
          rating: review.rating,
          body: review.body,
          contains_spoilers: review.contains_spoilers,
          created_at: review.created_at,
          likeCount,
          replyCount,
          author: review.profiles,
          href: `/title/${mediaType}/${review.tmdb_id}#review-${review.id}`,
        };
      })
    );

    return NextResponse.json({ reviews: enriched });
  } catch (error) {
    console.error("Top reviews error:", error);
    return NextResponse.json({ reviews: [] }, { status: 500 });
  }
}