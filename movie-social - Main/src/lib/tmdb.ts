const TMDB_BASE = "https://api.themoviedb.org/3";
const API_KEY = process.env.NEXT_PUBLIC_TMDB_API_KEY || process.env.TMDB_API_KEY;

export async function searchMulti(query: string) {
  if (!query.trim()) return { results: [] };
  
  const res = await fetch(
    `${TMDB_BASE}/search/multi?api_key=${API_KEY}&query=${encodeURIComponent(query)}&include_adult=false&language=en-US&page=1`,
    { next: { revalidate: 3600 } }
  );
  
  if (!res.ok) {
    console.error("TMDB search failed", res.status);
    return { results: [] };
  }
  
  return res.json();
}

export async function getTrending(mediaType: "all" | "movie" | "tv" = "all") {
  const res = await fetch(
    `${TMDB_BASE}/trending/${mediaType}/week?api_key=${API_KEY}&language=en-US`,
    { next: { revalidate: 1800 } }
  );
  
  if (!res.ok) return { results: [] };
  return res.json();
}

export async function getTitle(type: "movie" | "tv", id: string) {
  const res = await fetch(
    `${TMDB_BASE}/${type}/${id}?api_key=${API_KEY}&language=en-US&append_to_response=credits,release_dates,content_ratings`,
    { next: { revalidate: 86400 } }
  );
  
  if (!res.ok) return null;
  return res.json();
}

export async function getTitleDetails(type: "movie" | "tv", id: string) {
  return getTitle(type, id);
}

export function posterUrl(path: string | null, size: "w185" | "w342" | "w500" | "original" = "w342") {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export type WatchProviderInfo = {
  id: number;
  provider_name: string;
  logo_path: string | null;
};

export type WatchProvidersPayload = {
  region: string;
  link: string | null;
  stream: WatchProviderInfo[];
  rent: WatchProviderInfo[];
  buy: WatchProviderInfo[];
};

function dedupeProviders(list: WatchProviderInfo[]): WatchProviderInfo[] {
  const seen = new Set<number>();
  const out: WatchProviderInfo[] = [];
  for (const item of list) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function mapProviders(raw: { provider_id: number; provider_name: string; logo_path: string | null }[]): WatchProviderInfo[] {
  return (raw || []).map((p) => ({
    id: p.provider_id,
    provider_name: p.provider_name,
    logo_path: p.logo_path,
  }));
}

export async function getWatchProviders(
  type: "movie" | "tv",
  id: string,
  region?: string
): Promise<WatchProvidersPayload | null> {
  if (!API_KEY) return null;
  const watchRegion = region || process.env.TMDB_WATCH_REGION || "US";
  const res = await fetch(`${TMDB_BASE}/${type}/${id}/watch/providers?api_key=${API_KEY}`, {
    next: { revalidate: 86400 },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const regionData = data?.results?.[watchRegion];
  if (!regionData) {
    return { region: watchRegion, link: null, stream: [], rent: [], buy: [] };
  }
  return {
    region: watchRegion,
    link: regionData.link || null,
    stream: dedupeProviders(mapProviders(regionData.flatrate || [])),
    rent: dedupeProviders(mapProviders(regionData.rent || [])),
    buy: dedupeProviders(mapProviders(regionData.buy || [])),
  };
}
