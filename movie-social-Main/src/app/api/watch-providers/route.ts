import { NextRequest, NextResponse } from "next/server";
import { getWatchProviders } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get("type");
  const id = request.nextUrl.searchParams.get("id");
  const region = request.nextUrl.searchParams.get("region") || undefined;

  if (!id || (type !== "movie" && type !== "tv")) {
    return NextResponse.json({ error: "Invalid parameters" }, { status: 400 });
  }

  const providers = await getWatchProviders(type, id, region);
  return NextResponse.json({ providers });
}