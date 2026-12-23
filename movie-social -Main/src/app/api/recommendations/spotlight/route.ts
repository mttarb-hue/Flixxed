import { NextResponse } from "next/server";
import { DISCOVER_GENRES, slugForTmdbGenres, type DiscoverGenre } from "@/lib/discoverGenres";
import { discoverByGenre, getTitleGenreIds } from "@/lib/tmdbDiscover";
import { createClient } from "@/lib/supabase/server";

const TMDB_BASE = "https://api.themoviedb.org/3";
const API_KEY = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;

type Anchor = { tmdb_id: number; media_type: string; title: string | null };

async function fetchTrendingTop() {
  if (!API_KEY) return [] as any[];
  const res = await fetch(
    `${TMDB_BASE}/trending/movie/week?api_key=${API_KEY}&language=en-US&page=1`,
    { next: { revalidate: 1800 } }
  );
  if (!res.ok) return [];
  const data = await res.json();
  return (data.results || []).map((item: any) => ({ ...item, media_type: "movie" })).slice(0, 12);
}

function randomGenre(): DiscoverGenre {
  return DISCOVER_GENRES[Math.floor(Math.random() * DISCOVER_GENRES.length)];
}

function pickRandom<T>(items: T[]): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(Math.random() * items.length)];
}

function dedupeAnchors(items: Anchor[]): Anchor[] {
  const seen = new Set<string>();
  const out: Anchor[] = [];
  for (const item of items) {
    const key = `${item.media_type}-${item.tmdb_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

async function buildGenreSection(
  genre: DiscoverGenre,
  heading: string,
  headingType: "genre" | "because_you_liked" | "because_you_watched",
  exclude?: { tmdb_id: number; media_type: string }
) {
  const { results } = await discoverByGenre(genre, 1);
  const filtered = results
    .filter((item) => {
      if (!exclude) return true;
      return !(item.id === exclude.tmdb_id && item.media_type === exclude.media_type);
    })
    .slice(0, 12);

  return {
    available: true,
    headingType,
    heading,
    genre: { slug: genre.slug, label: genre.label },
    seeMoreHref: `/search?feed=${genre.slug}`,
    results: filtered,
  };
}

async function buildPersonalizedSection(anchor: Anchor, heading: string, headingType: "because_you_liked" | "because_you_watched") {
  const mediaType = anchor.media_type === "tv" ? "tv" : "movie";
  const genreIds = await getTitleGenreIds(mediaType, anchor.tmdb_id);
  const matchedGenre = slugForTmdbGenres(genreIds, mediaType) || randomGenre();

  return buildGenreSection(
    matchedGenre,
    heading,
    headingType,
    { tmdb_id: anchor.tmdb_id, media_type: mediaType }
  );
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const results = await fetchTrendingTop();
      return NextResponse.json({
        available: true,
        headingType: "top",
        heading: "Top movies right now",
        seeMoreHref: "/search",
        results,
      });
    }

    const [{ data: favourites }, { data: recentWatches }] = await Promise.all([
      supabase
        .from("watched")
        .select("tmdb_id, media_type, title")
        .eq("user_id", user.id)
        .eq("is_favourite", true)
        .order("created_at", { ascending: false })
        .limit(3),
      supabase
        .from("watched")
        .select("tmdb_id, media_type, title")
        .eq("user_id", user.id)
        .eq("is_favourite", false)
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

    const likedPool = favourites || [];
    const watchedPool = dedupeAnchors(recentWatches || []);

    const canLiked = likedPool.length > 0;
    const canWatched = watchedPool.length > 0;

    if (canLiked || canWatched) {
      let mode: "liked" | "watched";
      if (canLiked && canWatched) {
        mode = Math.random() < 0.5 ? "liked" : "watched";
      } else {
        mode = canLiked ? "liked" : "watched";
      }

      const anchor = mode === "liked" ? pickRandom(likedPool) : pickRandom(watchedPool);
      if (anchor) {
        const display = anchor.title || `${anchor.media_type} #${anchor.tmdb_id}`;
        if (mode === "liked") {
          return NextResponse.json(
            await buildPersonalizedSection(anchor, `Because you liked ${display}`, "because_you_liked")
          );
        }
        return NextResponse.json(
          await buildPersonalizedSection(anchor, `Because you watched ${display}`, "because_you_watched")
        );
      }
    }

    const genre = randomGenre();
    return NextResponse.json(await buildGenreSection(genre, genre.label, "genre"));
  } catch (error) {
    console.error("Spotlight error:", error);
    const genre = randomGenre();
    const fallback = await buildGenreSection(genre, genre.label, "genre");
    return NextResponse.json(fallback);
  }
}