import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { REMEMBER_ME_COOKIE } from "@/lib/rememberMe";
import { withRememberMeCookies } from "@/lib/supabase/cookieAdapter";

export async function createClient() {
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          const rememberValue = cookieStore.get(REMEMBER_ME_COOKIE)?.value;
          withRememberMeCookies(cookiesToSet, rememberValue).forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component – safe to ignore if middleware refreshes sessions
        }
      },
    },
  });
}
