import { NextRequest, NextResponse } from "next/server";
import { robustTitleSearch } from "@/lib/searchTitles";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q");

  if (!query || !query.trim()) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await robustTitleSearch(query);
    return NextResponse.json({ results });
  } catch (error) {
    console.error("TMDB search error:", error);
    return NextResponse.json({ results: [] }, { status: 500 });
  }
}
