import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    
    if (!error) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const meta = user.user_metadata ?? {};
        const profilePatch: Record<string, string> = {};
        if (typeof meta.username === "string" && meta.username.trim()) {
          profilePatch.username = meta.username.trim().toLowerCase();
        }
        try {
          const admin = createAdminClient();
          const { data: existing } = await admin
            .from("profiles")
            .select("display_name, username")
            .eq("id", user.id)
            .maybeSingle();

          if (
            typeof meta.full_name === "string" &&
            meta.full_name.trim() &&
            (!existing?.display_name?.trim() ||
              existing.display_name === "New User" ||
              existing.display_name === meta.full_name.trim())
          ) {
            profilePatch.display_name = meta.full_name.trim();
          }

          if (typeof meta.birthday === "string" && meta.birthday.trim()) {
            profilePatch.birthday = meta.birthday.trim();
          }

          if (Object.keys(profilePatch).length > 0) {
            await admin.from("profiles").update(profilePatch).eq("id", user.id);
          }
        } catch {
          // Login still succeeds if service role is missing or username is taken
        }
      }
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // Something went wrong
  return NextResponse.redirect(`${origin}/auth?error=auth_failed`);
}
