import type { SupabaseClient } from "@supabase/supabase-js";

export type ProfileRow = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  is_private?: boolean | null;
  avatar_url?: string | null;
  [key: string]: unknown;
};

export async function updateOwnProfile(
  supabase: SupabaseClient,
  userId: string,
  input: {
    display_name: string;
    username: string;
    bio: string;
    is_private: boolean;
  }
): Promise<{ data: ProfileRow | null; error: string | null }> {
  const display_name = input.display_name.trim();
  const username = input.username.trim().toLowerCase();
  const bio = input.bio.trim();

  if (!display_name) {
    return { data: null, error: "Display name cannot be empty." };
  }
  if (username && (username.length < 3 || username.length > 20)) {
    return { data: null, error: "Username must be 3–20 characters." };
  }
  if (username && !/^[a-z0-9._]+$/.test(username)) {
    return { data: null, error: "Username can only use letters, numbers, . and _" };
  }

  const basePatch: Record<string, unknown> = {
    display_name,
    username: username || null,
    bio: bio || null,
  };

  let { data, error } = await supabase
    .from("profiles")
    .update({
      ...basePatch,
      is_private: input.is_private,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId)
    .select("*")
    .single();

  if (error) {
    const msg = error.message || "";
    if (msg.includes("is_private") || msg.includes("updated_at")) {
      const retry = await supabase
        .from("profiles")
        .update(basePatch)
        .eq("id", userId)
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }
  }

  if (error) {
    if (error.code === "23505" || msgIncludesUniqueUsername(error.message)) {
      return { data: null, error: "Username is already taken." };
    }
    return { data: null, error: error.message || "Could not save profile." };
  }

  if (!data) {
    return {
      data: null,
      error:
        "Profile did not update. Run supabase-fix-profiles.sql in Supabase if this keeps happening.",
    };
  }

  const { error: authError } = await supabase.auth.updateUser({
    data: { full_name: display_name },
  });
  if (authError) {
    console.warn("Auth metadata sync failed:", authError.message);
  }

  return { data: data as ProfileRow, error: null };
}

function msgIncludesUniqueUsername(message: string) {
  const lower = message.toLowerCase();
  return lower.includes("username") && (lower.includes("unique") || lower.includes("duplicate"));
}