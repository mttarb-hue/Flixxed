import { type DiscoverGenre, genreBySlug } from "@/lib/discoverGenres";

const TMDB_BASE = "https://api.themoviedb.org/3";
const API_KEY = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;

function withApiKey(path: string) {
  return `${TMDB_BASE}${path}${path.includes("?") ? "&" : "?"}api_key=${API_KEY}&language=en-US`;
}

async function fetchDiscover(path: string, page: number) {
  if (!API_KEY) return { results: [] as any[], total_pages: 0 };
  const res = await fetch(withApiKey(`${path}&page=${page}`), { next: { revalidate: 1800 } });
  if (!res.ok) return { results: [] as any[], total_pages: 0 };
  return res.json();
}

function normalizeItem(item: any, mediaType: "movie" | "tv") {
  return {
    ...item,
    id: item.id,
    media_type: mediaType,
    title: item.title,
    name: item.name,
  };
}

export type DiscoverSort = "popularity" | "title" | "year";
export type DiscoverCertFilter = "all" | "g" | "pg" | "pg13" | "r" | "15";

export interface DiscoverFilterOptions {
  sort?: DiscoverSort;
  year?: number | null;
  cert?: DiscoverCertFilter;
}

export async function discoverByGenreSlug(slug: string, page = 1, options: DiscoverFilterOptions = {}) {
  const genre = genreBySlug(slug);
  if (!genre) {
    return { results: [], page, total_pages: 0 };
  }
  return discoverByGenre(genre, page, options);
}

export async function discoverTrendingFiltered(page = 1, options: DiscoverFilterOptions = {}) {
  const pseudo: DiscoverGenre = { slug: "horror", label: "All" };
  const tasks: Promise<{ results: any[]; total_pages?: number }>[] = [
    fetchDiscover(movieDiscoverQuery(pseudo, options), page).then(
      (data) => ({
        results: (data.results || []).map((r: any) => normalizeItem(r, "movie")),
        total_pages: data.total_pages,
      })
    ),
    fetchDiscover(tvDiscoverQuery(pseudo, options), page).then((data) => ({
      results: (data.results || []).map((r: any) => normalizeItem(r, "tv")),
      total_pages: data.total_pages,
    })),
  ];
  const chunks = await Promise.all(tasks);
  const merged = chunks.flatMap((c) => c.results);
  const seen = new Set<string>();
  const results = merged.filter((item) => {
    const key = `${item.media_type}-${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const sort = options.sort || "popularity";
  if (sort === "title") {
    results.sort((a, b) => (a.title || a.name || "").localeCompare(b.title || b.name || ""));
  } else if (sort === "year") {
    results.sort(
      (a, b) =>
        (b.release_date || b.first_air_date || "").localeCompare(a.release_date || a.first_air_date || "")
    );
  } else {
    results.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }
  return { results, page, total_pages: Math.max(...chunks.map((c) => c.total_pages || 1), 1) };
}

function movieDiscoverQuery(genre: DiscoverGenre, options: DiscoverFilterOptions) {
  const params = new URLSearchParams();
  const sort = options.sort || "popularity";
  if (sort === "title") params.set("sort_by", "title.asc");
  else if (sort === "year") params.set("sort_by", "primary_release_date.desc");
  else params.set("sort_by", "popularity.desc");
  if (genre.movieGenreId) params.set("with_genres", String(genre.movieGenreId));
  if (options.year) {
    params.set("primary_release_date.gte", `${options.year}-01-01`);
    params.set("primary_release_date.lte", `${options.year}-12-31`);
  }
  const cert = options.cert || "all";
  if (cert === "g") params.set("certification_country", "US"), params.set("certification", "G");
  if (cert === "pg") params.set("certification_country", "US"), params.set("certification", "PG");
  if (cert === "pg13") params.set("certification_country", "US"), params.set("certification", "PG-13");
  if (cert === "r") params.set("certification_country", "US"), params.set("certification", "R");
  if (cert === "15") params.set("certification_country", "GB"), params.set("certification", "15");
  return `/discover/movie?${params.toString()}`;
}

function tvDiscoverQuery(genre: DiscoverGenre, options: DiscoverFilterOptions) {
  const params = new URLSearchParams();
  const sort = options.sort || "popularity";
  if (sort === "title") params.set("sort_by", "name.asc");
  else if (sort === "year") params.set("sort_by", "first_air_date.desc");
  else params.set("sort_by", "popularity.desc");
  if (genre.tvGenreId) params.set("with_genres", String(genre.tvGenreId));
  else if (genre.tvKeywordId) params.set("with_keywords", String(genre.tvKeywordId));
  if (options.year) {
    params.set("first_air_date.gte", `${options.year}-01-01`);
    params.set("first_air_date.lte", `${options.year}-12-31`);
  }
  return `/discover/tv?${params.toString()}`;
}

export async function discoverByGenre(genre: DiscoverGenre, page = 1, options: DiscoverFilterOptions = {}) {
  const tasks: Promise<{ results: any[]; total_pages?: number }>[] = [];

  if (genre.movieGenreId) {
    tasks.push(
      fetchDiscover(movieDiscoverQuery(genre, options), page).then(
        (data) => ({
          results: (data.results || []).map((r: any) => normalizeItem(r, "movie")),
          total_pages: data.total_pages,
        })
      )
    );
  }

  if (genre.tvGenreId || genre.tvKeywordId) {
    tasks.push(
      fetchDiscover(tvDiscoverQuery(genre, options), page).then((data) => ({
        results: (data.results || []).map((r: any) => normalizeItem(r, "tv")),
        total_pages: data.total_pages,
      }))
    );
  }

  const chunks = await Promise.all(tasks);
  const merged = chunks.flatMap((c) => c.results);
  const seen = new Set<string>();
  const results = merged.filter((item) => {
    const key = `${item.media_type}-${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const sort = options.sort || "popularity";
  if (sort === "title") {
    results.sort((a, b) => (a.title || a.name || "").localeCompare(b.title || b.name || ""));
  } else if (sort === "year") {
    results.sort(
      (a, b) =>
        (b.release_date || b.first_air_date || "").localeCompare(a.release_date || a.first_air_date || "")
    );
  } else {
    results.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  }
  const total_pages = Math.max(...chunks.map((c) => c.total_pages || 1), 1);

  return { results, page, total_pages };
}

export async function getTitleGenreIds(mediaType: "movie" | "tv", tmdbId: number) {
  if (!API_KEY) return [] as number[];
  const res = await fetch(withApiKey(`/${mediaType}/${tmdbId}`), { next: { revalidate: 86400 } });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.genres || []).map((g: { id: number }) => g.id);
}