import {
  applyRememberMeToCookieOptions,
  isRememberMeEnabled,
  REMEMBER_ME_COOKIE,
} from "@/lib/rememberMe";

type CookieToSet = {
  name: string;
  value: string;
  options?: {
    maxAge?: number;
    expires?: Date | string | number;
    path?: string;
    domain?: string;
    sameSite?: boolean | "lax" | "strict" | "none";
    secure?: boolean;
    httpOnly?: boolean;
  };
};

export function withRememberMeCookies<T extends CookieToSet>(
  cookiesToSet: T[],
  rememberValue: string | undefined
) {
  const remember = isRememberMeEnabled(rememberValue);
  return cookiesToSet.map((cookie) => ({
    ...cookie,
    options: applyRememberMeToCookieOptions(cookie.options, remember),
  }));
}

export function rememberValueFromCookieList(
  cookies: { name: string; value: string }[]
) {
  return cookies.find((cookie) => cookie.name === REMEMBER_ME_COOKIE)?.value;
}
