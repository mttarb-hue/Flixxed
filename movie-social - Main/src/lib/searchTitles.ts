const TMDB_BASE = "https://api.themoviedb.org/3";
const API_KEY = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;

const STOP_WORDS = new Set(["the", "a", "an", "of", "and", "with", "to", "in", "on", "for", "at"]);

const TITLE_ALIASES: Record<string, string> = {
  tvd: "The Vampire Diaries",
  mlwtwb: "My Life with the Walter Boys",
  mlwwb: "My Life with the Walter Boys",
  tsitp: "The Summer I Turned Pretty",
  sitp: "The Summer I Turned Pretty",
  got: "Game of Thrones",
  hotd: "House of the Dragon",
  twd: "The Walking Dead",
  tbbt: "The Big Bang Theory",
  himym: "How I Met Your Mother",
  pll: "Pretty Little Liars",
  atla: "Avatar The Last Airbender",
  lok: "The Legend of Korra",
  aot: "Attack on Titan",
  jjk: "Jujutsu Kaisen",
  mha: "My Hero Academia",
  st: "Stranger Things",
  hoc: "House of Cards",
  b99: "Brooklyn Nine-Nine",
  greys: "Grey's Anatomy",
  greysanatomy: "Grey's Anatomy",
  theoffice: "The Office",
  friends: "Friends",
  gilmore: "Gilmore Girls",
  gg: "Gilmore Girls",
  gossipgirl: "Gossip Girl",
  outerbanks: "Outer Banks",
  obx: "Outer Banks",
  wednesday: "Wednesday",
  squidgame: "Squid Game",
  squid: "Squid Game",
  thelastofus: "The Last of Us",
  tlou: "The Last of Us",
  theboys: "The Boys",
  invincible: "Invincible",
  arcane: "Arcane",
  onepiece: "One Piece",
  op: "One Piece",
  demonslayer: "Demon Slayer",
  ds: "Demon Slayer",
  naruto: "Naruto",
  hp: "Harry Potter",
  lotr: "The Lord of the Rings",
  hobbit: "The Hobbit",
  sw: "Star Wars",
  mcu: "Marvel",
  dune: "Dune",
};

type TitleResult = {
  id: number;
  media_type?: string;
  title?: string;
  name?: string;
  poster_path?: string | null;
  popularity?: number;
  [key: string]: unknown;
};

let catalogCache: { loadedAt: number; items: TitleResult[] } | null = null;

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compact(value: string) {
  return normalize(value).replace(/\s/g, "");
}

function titleOf(item: TitleResult) {
  return item.title || item.name || "";
}

function levenshtein(a: string, b: string) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 0; i < a.length; i++) {
    let last = i;
    prev[0] = i + 1;
    for (let j = 0; j < b.length; j++) {
      const next = a[i] === b[j] ? last : Math.min(last, prev[j], prev[j + 1]) + 1;
      last = prev[j + 1];
      prev[j + 1] = next;
    }
  }
  return prev[b.length];
}

function initials(title: string, skipStopWords: boolean) {
  return normalize(title)
    .split(" ")
    .filter((word) => word && (!skipStopWords || !STOP_WORDS.has(word)))
    .map((word) => word[0])
    .join("");
}

function allowedDistance(token: string) {
  if (token.length <= 3) return 0;
  if (token.length <= 6) return 1;
  return 2;
}

export function fuzzyScore(query: string, title: string) {
  const q = normalize(query);
  const t = normalize(title);
  if (!q || !t) return 0;
  if (t === q) return 100;
  if (compact(t) === compact(q)) return 98;
  if (initials(title, true) === compact(query) || initials(title, false) === compact(query)) return 96;
  if (t.startsWith(q) || t.includes(` ${q}`)) return 90;
  if (t.includes(q) || q.includes(t)) return 84;

  const qTokens = q.split(" ");
  const tTokens = t.split(" ");
  let matched = 0;
  let distanceTotal = 0;
  for (const qToken of qTokens) {
    let best = Infinity;
    for (const tToken of tTokens) {
      best = Math.min(best, levenshtein(qToken, tToken));
    }
    distanceTotal += best;
    if (best <= allowedDistance(qToken)) matched += 1;
  }
  const tokenRatio = matched / qTokens.length;
  if (tokenRatio === 1) return 82 - Math.min(distanceTotal, 8);
  if (tokenRatio >= 0.6) return 60 + tokenRatio * 15;

  const dist = levenshtein(q, t);
  const maxLen = Math.max(q.length, t.length);
  return Math.max(0, 70 * (1 - dist / maxLen));
}

async function tmdb(path: string) {
  if (!API_KEY) return null;
  const join = path.includes("?") ? "&" : "?";
  const res = await fetch(
    `${TMDB_BASE}${path}${join}api_key=${API_KEY}&language=en-US`,
    { next: { revalidate: 3600 } }
  );
  if (!res.ok) return null;
  return res.json();
}

async function searchTmdb(query: string) {
  const data = await tmdb(`/search/multi?query=${encodeURIComponent(query)}&include_adult=false&page=1`);
  return ((data?.results || []) as TitleResult[]).filter(
    (item) => item.media_type === "movie" || item.media_type === "tv"
  );
}

async function loadCatalog() {
  if (catalogCache && Date.now() - catalogCache.loadedAt < 1000 * 60 * 30) {
    return catalogCache.items;
  }

  const requests = [
    tmdb("/trending/all/week?page=1"),
    tmdb("/trending/all/week?page=2"),
    tmdb("/movie/popular?page=1"),
    tmdb("/movie/popular?page=2"),
    tmdb("/movie/popular?page=3"),
    tmdb("/tv/popular?page=1"),
    tmdb("/tv/popular?page=2"),
    tmdb("/tv/popular?page=3"),
    tmdb("/tv/popular?page=4"),
    tmdb("/tv/on_the_air?page=1"),
    tmdb("/movie/now_playing?page=1"),
  ];
  const pages = await Promise.all(requests);
  const items: TitleResult[] = [];
  const seen = new Set<string>();

  pages.forEach((page, index) => {
    const mediaFallback = index >= 5 && index <= 9 ? "tv" : index >= 2 && index <= 4 ? "movie" : index === 10 ? "movie" : undefined;
    for (const item of page?.results || []) {
      const mediaType = item.media_type || mediaFallback || (item.title ? "movie" : "tv");
      if (mediaType !== "movie" && mediaType !== "tv") continue;
      const key = `${mediaType}-${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ ...item, media_type: mediaType });
    }
  });

  catalogCache = { loadedAt: Date.now(), items };
  return items;
}

function typoQueries(query: string) {
  const tokens = normalize(query).split(" ").filter(Boolean);
  const variants = new Set<string>();
  tokens.forEach((token, index) => {
    if (token.length < 5) return;
    for (let i = 0; i < token.length; i++) {
      const next = [...tokens];
      next[index] = token.slice(0, i) + token.slice(i + 1);
      if (next[index].length >= 3) variants.add(next.join(" "));
    }
  });
  const longest = [...tokens].sort((a, b) => b.length - a.length)[0];
  if (longest && longest.length >= 4) variants.add(longest);
  return [...variants].slice(0, 10);
}

function mergeResults(groups: TitleResult[][]) {
  const seen = new Set<string>();
  const merged: TitleResult[] = [];
  for (const group of groups) {
    for (const item of group) {
      const mediaType = item.media_type || (item.title ? "movie" : "tv");
      const key = `${mediaType}-${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...item, media_type: mediaType });
    }
  }
  return merged;
}

export async function robustTitleSearch(query: string) {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const alias = TITLE_ALIASES[compact(trimmed)];
  const catalog = await loadCatalog();
  const catalogHits = catalog
    .map((item) => ({ item, score: fuzzyScore(trimmed, titleOf(item)) }))
    .filter((row) => row.score >= 62)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((row) => row.item);

  const searches = [searchTmdb(trimmed)];
  if (alias) searches.push(searchTmdb(alias));
  if (catalogHits[0]) searches.push(searchTmdb(titleOf(catalogHits[0])));

  const direct = await Promise.all(searches);
  let merged = mergeResults([...direct, catalogHits]);

  const strong = merged.filter((item) => fuzzyScore(trimmed, titleOf(item)) >= 70);
  if (strong.length < 3) {
    const extraQueries = typoQueries(trimmed);
    const extra = await Promise.all(extraQueries.map((variant) => searchTmdb(variant)));
    merged = mergeResults([merged, ...extra, catalogHits]);
  }

  return merged
    .map((item) => ({ item, score: fuzzyScore(alias || trimmed, titleOf(item)) + fuzzyScore(trimmed, titleOf(item)) }))
    .sort((a, b) => b.score - a.score || (b.item.popularity || 0) - (a.item.popularity || 0))
    .map((row) => row.item)
    .slice(0, 20);
}
