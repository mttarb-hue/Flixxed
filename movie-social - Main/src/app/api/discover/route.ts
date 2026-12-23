import { NextRequest, NextResponse } from "next/server";
import {
  discoverByGenreSlug,
  discoverTrendingFiltered,
  type DiscoverCertFilter,
  type DiscoverSort,
} from "@/lib/tmdbDiscover";

function parseOptions(req: NextRequest): {
  sort: DiscoverSort;
  cert: DiscoverCertFilter;
  year: number | null;
} {
  const sortParam = req.nextUrl.searchParams.get("sort") || "popularity";
  const certParam = req.nextUrl.searchParams.get("cert") || "all";
  const yearRaw = req.nextUrl.searchParams.get("year");
  const year = yearRaw ? Number(yearRaw) : null;
  const sort: DiscoverSort =
    sortParam === "title" || sortParam === "year" ? sortParam : "popularity";
  const cert: DiscoverCertFilter =
    certParam === "g" ||
    certParam === "pg" ||
    certParam === "pg13" ||
    certParam === "r" ||
    certParam === "15"
      ? certParam
      : "all";
  return {
    sort,
    cert,
    year: year && Number.isFinite(year) ? year : null,
  };
}

export async function GET(req: NextRequest) {
  const genre = req.nextUrl.searchParams.get("genre");
  const mode = req.nextUrl.searchParams.get("mode");
  const page = Number(req.nextUrl.searchParams.get("page") || "1");
  const options = parseOptions(req);
  const pageNum = Number.isFinite(page) && page > 0 ? page : 1;

  try {
    if (mode === "trending" || !genre) {
      const data = await discoverTrendingFiltered(pageNum, options);
      return NextResponse.json(data);
    }

    if (!genre) {
      return NextResponse.json({ results: [], page: 1, total_pages: 0 }, { status: 400 });
    }

    const data = await discoverByGenreSlug(genre, pageNum, options);
    return NextResponse.json(data);
  } catch (error) {
    console.error("Discover error:", error);
    return NextResponse.json({ results: [], page: 1, total_pages: 0 }, { status: 500 });
  }
}