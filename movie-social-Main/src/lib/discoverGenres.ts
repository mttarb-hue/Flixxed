export type DiscoverGenreSlug =
  | "horror"
  | "thriller"
  | "romance"
  | "comedy"
  | "drama"
  | "sci-fi"
  | "action"
  | "fantasy"
  | "animation"
  | "mystery";

export interface DiscoverGenre {
  slug: DiscoverGenreSlug;
  label: string;
  movieGenreId?: number;
  tvGenreId?: number;
  tvKeywordId?: number;
}

export const DISCOVER_GENRES: DiscoverGenre[] = [
  { slug: "horror", label: "Horror", movieGenreId: 27, tvKeywordId: 11162 },
  { slug: "thriller", label: "Thriller", movieGenreId: 53, tvGenreId: 9648 },
  { slug: "romance", label: "Romance", movieGenreId: 10749 },
  { slug: "comedy", label: "Comedy", movieGenreId: 35, tvGenreId: 35 },
  { slug: "drama", label: "Drama", movieGenreId: 18, tvGenreId: 18 },
  { slug: "sci-fi", label: "Sci-Fi", movieGenreId: 878, tvGenreId: 10765 },
  { slug: "action", label: "Action", movieGenreId: 28, tvGenreId: 10759 },
  { slug: "fantasy", label: "Fantasy", movieGenreId: 14, tvGenreId: 10765 },
  { slug: "animation", label: "Animation", movieGenreId: 16, tvGenreId: 16 },
  { slug: "mystery", label: "Mystery", movieGenreId: 9648, tvGenreId: 9648 },
];

const MOVIE_GENRE_LABELS: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  53: "Thriller",
  10752: "War",
  37: "Western",
};

const TV_GENRE_LABELS: Record<number, string> = {
  10759: "Action & Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  10762: "Kids",
  9648: "Mystery",
  10765: "Sci-Fi & Fantasy",
  37: "Western",
};

export function genreBySlug(slug: string): DiscoverGenre | undefined {
  return DISCOVER_GENRES.find((g) => g.slug === slug);
}

export function slugForTmdbGenres(genreIds: number[], mediaType: "movie" | "tv"): DiscoverGenre | null {
  const preferred = DISCOVER_GENRES.flatMap((g) => {
    const ids: number[] = [];
    if (mediaType === "movie" && g.movieGenreId) ids.push(g.movieGenreId);
    if (mediaType === "tv") {
      if (g.tvGenreId) ids.push(g.tvGenreId);
      if (g.slug === "horror" && g.tvKeywordId) ids.push(g.tvKeywordId);
    }
    return ids.map((id) => ({ id, genre: g }));
  });

  for (const genreId of genreIds) {
    const match = preferred.find((row) => row.id === genreId);
    if (match) return match.genre;
  }

  const labelMap = mediaType === "movie" ? MOVIE_GENRE_LABELS : TV_GENRE_LABELS;
  const fallbackId = genreIds.find((id) => labelMap[id]);
  if (!fallbackId) return null;

  const label = labelMap[fallbackId];
  const byLabel = DISCOVER_GENRES.find(
    (g) => g.label.toLowerCase() === label.toLowerCase() || label.toLowerCase().includes(g.label.toLowerCase())
  );
  return byLabel || null;
}