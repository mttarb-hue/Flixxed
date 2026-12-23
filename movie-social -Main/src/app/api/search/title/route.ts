import { NextRequest, NextResponse } from "next/server";
import { getTitle } from "@/lib/tmdb";

export async function GET(req: NextRequest) {
  const type = req.nextUrl.searchParams.get("type");
  const id = req.nextUrl.searchParams.get("id");
  if (!type || !id) {
    return NextResponse.json({ error: "Missing type or id" }, { status: 400 });
  }
  const mediaType = type === "tv" ? "tv" : "movie";
  const data = await getTitle(mediaType, id);
  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return NextResponse.json({
    title: data.title,
    name: data.name,
    poster_path: data.poster_path,
    genres: data.genres || [],
  });
}