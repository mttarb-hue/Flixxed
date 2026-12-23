import { NextRequest, NextResponse } from "next/server";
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

function matchesUsername(review: ReviewRow, needle: string): boolean {
  return (review.profiles?.username?.toLowerCase() || "").includes(needle);
}

function matchesProfile(review: ReviewRow, needle: string): boolean {
  const username = review.profiles?.username?.toLowerCase() || "";
  const displayName = review.profiles?.display_name?.toLowerCase() || "";
  return username.includes(needle) || displayName.includes(needle);
}

function matchesBody(review: ReviewRow, needle: string): boolean {
  return (review.body || "").toLowerCase().includes(needle);
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  const textOnly = req.nextUrl.searchParams.get("scope") === "discover";
  if (!q || q.length < 2) {
    return NextResponse.json({ reviews: [] });
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const followingIds = await getFollowingIdSet(supabase, user?.id);

    const { data: rows, error } = await supabase
      .from("reviews")
      .select(
        "id, user_id, tmdb_id, media_type, rating, body, contains_spoilers, created_at, profiles:user_id(id, username, display_name, avatar_url, is_private)"
      )
      .order("created_at", { ascending: false })
      .limit(400);

    if (error || !rows?.length) {
      return NextResponse.json({ reviews: [] });
    }

    const needle = q.toLowerCase();
    const visible = (rows as ReviewRow[]).filter((row) =>
      canViewUserReview(row.user_id, row.profiles, user?.id, followingIds)
    );

    const matched: ReviewRow[] = [];
    const titleCheck: ReviewRow[] = [];

    for (const row of visible) {
      const profileMatch = textOnly ? matchesUsername(row, needle) : matchesProfile(row, needle);
      if (matchesBody(row, needle) || profileMatch) {
        matched.push(row);
      } else if (!textOnly) {
        titleCheck.push(row);
      }
    }

    const titleCache = new Map<string, string>();
    const uniqueKeys = [...new Set(titleCheck.map((r) => `${r.media_type}:${r.tmdb_id}`))];

    await Promise.all(
      uniqueKeys.map(async (key) => {
        const [mediaType, id] = key.split(":");
        const type = mediaType === "tv" ? "tv" : "movie";
        try {
          const details = await getTitle(type, id);
          const title =
            type === "movie"
              ? (details as { title?: string })?.title
              : (details as { name?: string })?.name;
          titleCache.set(key, (title || "").toLowerCase());
        } catch {
          titleCache.set(key, "");
        }
      })
    );

    for (const row of titleCheck) {
      const key = `${row.media_type}:${row.tmdb_id}`;
      const title = titleCache.get(key) || "";
      if (title.includes(needle)) matched.push(row);
    }

    matched.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const limited = matched.slice(0, 40);
    const enrichKeys = [...new Set(limited.map((r) => `${r.media_type}:${r.tmdb_id}`))];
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

    const reviews = limited.map((row) => {
      const key = `${row.media_type}:${row.tmdb_id}`;
      const mediaType = row.media_type === "tv" ? "tv" : "movie";
      const meta = metaCache.get(key) || { title: `Title #${row.tmdb_id}`, poster_path: null };
      return {
        id: row.id,
        tmdb_id: row.tmdb_id,
        media_type: mediaType,
        rating: row.rating,
        body: row.body,
        contains_spoilers: row.contains_spoilers,
        created_at: row.created_at,
        title: meta.title,
        poster_path: meta.poster_path,
        author: row.profiles
          ? {
              id: row.profiles.id,
              username: row.profiles.username,
              display_name: row.profiles.display_name,
              avatar_url: row.profiles.avatar_url,
            }
          : null,
      };
    });

    return NextResponse.json({ reviews });
  } catch (error) {
    console.error("Review search error:", error);
    return NextResponse.json({ reviews: [] }, { status: 500 });
  }
}