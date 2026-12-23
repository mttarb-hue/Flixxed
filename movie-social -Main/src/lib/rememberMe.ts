export const REMEMBER_ME_COOKIE = "flixxed-remember-me";
export const REMEMBER_ME_MAX_AGE = 60 * 60 * 24 * 400;

export function isRememberMeEnabled(value: string | undefined | null) {
  return value !== "0";
}

export function rememberMeCookieValue(remember: boolean) {
  return remember ? "1" : "0";
}

export function applyRememberMeToCookieOptions<T extends { maxAge?: number; expires?: Date | string | number }>(
  options: T | undefined,
  remember: boolean
): T | undefined {
  if (!options || remember || options.maxAge === 0) return options;
  const next = { ...options };
  delete next.maxAge;
  delete next.expires;
  return next;
}

export function readBrowserRememberMe() {
  if (typeof document === "undefined") return true;
  const match = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${REMEMBER_ME_COOKIE}=`));
  return isRememberMeEnabled(match?.split("=")[1]);
}

export function writeBrowserRememberMe(remember: boolean) {
  if (typeof document === "undefined") return;
  const value = rememberMeCookieValue(remember);
  const persistent = remember ? `; max-age=${REMEMBER_ME_MAX_AGE}` : "";
  document.cookie = `${REMEMBER_ME_COOKIE}=${value}; path=/; samesite=lax${persistent}`;
}
