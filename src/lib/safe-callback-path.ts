/**
 * The login page's `callbackUrl` comes straight from the query string, and the login form loads it
 * with `window.location.assign`, which (unlike `router.push`) does not block `javascript:` URLs.
 * So it is used only when it is a same-origin PATH, the only thing `proxy.ts` ever sets; anything
 * else (a script URL, another origin, `//host`, `/\host`, a leading space, control characters)
 * gives the role-based fallback. Pure, no `next/*` imports. Nothing is trimmed on purpose.
 */

const DUMMY_ORIGIN = "http://x.invalid";

const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/;

export const safeCallbackPath = (callbackUrl: string | undefined, fallback: string): string => {
  if (typeof callbackUrl !== "string" || !callbackUrl.startsWith("/")) return fallback;
  if (callbackUrl.startsWith("//") || callbackUrl.startsWith("/\\")) return fallback;
  if (CONTROL_CHARACTER.test(callbackUrl)) return fallback;

  const pathEnd = callbackUrl.search(/[?#]/);
  const path = pathEnd === -1 ? callbackUrl : callbackUrl.slice(0, pathEnd);

  if (path.includes("\\")) return fallback;

  try {
    if (new URL(callbackUrl, DUMMY_ORIGIN).origin !== DUMMY_ORIGIN) return fallback;
  } catch {
    return fallback;
  }

  return callbackUrl;
};
