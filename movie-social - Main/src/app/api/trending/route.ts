import { NextRequest, NextResponse } from "next/server";

const TMDB_BASE = "https://api.themoviedb.org/3";
const API_KEY = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY;

export async function GET(req: NextRequest) {
  const page = req.nextUrl.searchParams.get("page") || "1";

  if (!API_KEY) {
    return NextResponse.json({ results: [], page: 1, total_pages: 0 });
  }

  try {
    const res = await fetch(
      `${TMDB_BASE}/trending/all/week?api_key=${API_KEY}&language=en-US&page=${page}`,
      { next: { revalidate: 1800 } }
    );
    if (!res.ok) return NextResponse.json({ results: [], page: 1, total_pages: 0 });
    const data = await res.json();
    // Only movies and TV
    data.results = (data.results || []).filter(
      (r: any) => r.media_type === "movie" || r.media_type === "tv"
    );
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ results: [], page: 1, total_pages: 0 });
  }
}
