import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let status: "online" | "idle" | "offline" = "offline";
  try {
    const body = await req.json();
    if (body.status === "online" || body.status === "idle" || body.status === "offline") {
      status = body.status;
    }
  } catch {
    status = "offline";
  }

  const now = new Date().toISOString();
  await supabase.from("user_presence").upsert({
    user_id: user.id,
    status,
    last_seen: now,
    updated_at: now,
  });

  return NextResponse.json({ ok: true });
}