import { createBrowserClient } from "@supabase/ssr";
import { readBrowserRememberMe } from "@/lib/rememberMe";
import { withRememberMeCookies } from "@/lib/supabase/cookieAdapter";

function parseBrowserCookies() {
  if (typeof document === "undefined") return [];
  return document.cookie
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const index = part.indexOf("=");
      const name = index >= 0 ? part.slice(0, index) : part;
      const value = index >= 0 ? part.slice(index + 1) : "";
      try {
        return { name: decodeURIComponent(name), value: decodeURIComponent(value) };
      } catch {
        return { name, value };
      }
    });
}

function serializeBrowserCookie(
  name: string,
  value: string,
  options?: {
    maxAge?: number;
    expires?: Date | string | number;
    path?: string;
    domain?: string;
    sameSite?: boolean | "lax" | "strict" | "none";
    secure?: boolean;
  }
) {
  let cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}`;
  cookie += `; path=${options?.path || "/"}`;
  if (options?.maxAge !== undefined) cookie += `; max-age=${options.maxAge}`;
  if (options?.expires) {
    const expires = options.expires instanceof Date ? options.expires : new Date(options.expires);
    cookie += `; expires=${expires.toUTCString()}`;
  }
  if (options?.domain) cookie += `; domain=${options.domain}`;
  if (options?.sameSite) cookie += `; samesite=${options.sameSite === true ? "strict" : options.sameSite}`;
  if (options?.secure) cookie += "; secure";
  return cookie;
}

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  return createBrowserClient(url, key, {
    cookies: {
      getAll() {
        return parseBrowserCookies();
      },
      setAll(cookiesToSet) {
        const remember = readBrowserRememberMe() ? "1" : "0";
        withRememberMeCookies(cookiesToSet, remember).forEach(({ name, value, options }) => {
          document.cookie = serializeBrowserCookie(name, value, options);
        });
      },
    },
  });
}
