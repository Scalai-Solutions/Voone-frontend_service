import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The signed `voone_sandbox` cookie that puts a signed-in owner or manager into their clinic's
 * test twin ("Modo prueba").
 *
 * Format: `<base64url(JSON payload)>.<base64url(HMAC-SHA256(secret, <base64url payload>))>`.
 * The HMAC is over the encoded payload exactly as it travels, so there is no re-serialisation
 * step to disagree about. The secret is NEXTAUTH_SECRET. Pure (node:crypto only) so it can be
 * tested without Next; `getCurrentSession` is the only reader and the enter route the only writer.
 *
 * A cookie that fails any check is treated as absent, which leaves the session on the REAL
 * clinic: failing closed must never land on a twin, and must never land on another clinic.
 */

export const SANDBOX_COOKIE_NAME = "voone_sandbox";
export const SANDBOX_COOKIE_MAX_AGE_SECONDS = 8 * 60 * 60;
/**
 * How far ahead of the verifier's clock the issuer's may be. Without it a replica whose clock is a
 * little behind the issuer's reads a freshly issued cookie as "lives longer than 8 h", rejects it,
 * and "enter" lands on the real dashboard.
 */
export const SANDBOX_COOKIE_CLOCK_SKEW_MS = 60_000;

export type SandboxCookiePayload = {
  userId: string;
  /** The clinic the user logged in with; the overlay applies only while it still matches. */
  realClinicId: string;
  twinId: string;
  twinSlug: string;
  /** Epoch milliseconds. */
  expiresAt: number;
};

const sign = (encodedPayload: string, secret: string): string =>
  createHmac("sha256", secret).update(encodedPayload).digest("base64url");

const nonEmptyString = (value: unknown): value is string => typeof value === "string" && value.length > 0;

export const signSandboxCookie = (payload: SandboxCookiePayload, secret: string): string => {
  if (!secret) {
    throw new Error("A sandbox cookie cannot be signed without a secret");
  }

  const encoded = Buffer.from(
    JSON.stringify({
      userId: payload.userId,
      realClinicId: payload.realClinicId,
      twinId: payload.twinId,
      twinSlug: payload.twinSlug,
      expiresAt: payload.expiresAt,
    }),
    "utf8",
  ).toString("base64url");

  return `${encoded}.${sign(encoded, secret)}`;
};

export const verifySandboxCookie = (
  value: string | undefined,
  secret: string,
  now: number,
): SandboxCookiePayload | null => {
  if (!value || !secret) return null;

  const parts = value.split(".");

  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encoded, signature] = parts;
  const expected = Buffer.from(sign(encoded, secret), "utf8");
  const received = Buffer.from(signature, "utf8");

  // Lengths first: timingSafeEqual throws on a mismatch, and a length is not secret.
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  let parsed: unknown;

  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const { userId, realClinicId, twinId, twinSlug, expiresAt } = parsed as Record<string, unknown>;

  if (
    !nonEmptyString(userId) ||
    !nonEmptyString(realClinicId) ||
    !nonEmptyString(twinId) ||
    !nonEmptyString(twinSlug) ||
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt)
  ) {
    return null;
  }

  // Expired, or claiming a lifetime the enter route never issues (give or take the issuer's clock
  // being up to SANDBOX_COOKIE_CLOCK_SKEW_MS ahead of this one).
  if (
    expiresAt <= now ||
    expiresAt > now + SANDBOX_COOKIE_MAX_AGE_SECONDS * 1000 + SANDBOX_COOKIE_CLOCK_SKEW_MS
  ) {
    return null;
  }

  return { userId, realClinicId, twinId, twinSlug, expiresAt };
};

/**
 * The cookie's attributes: HttpOnly (the browser's scripts never see it), SameSite=Lax, Path=/,
 * Secure in production, 8 h. Clearing uses the same attributes with no lifetime, so the browser
 * replaces the cookie rather than keeping a second one.
 */
export const sandboxCookieOptions = (
  production: boolean,
  { clear = false }: { clear?: boolean } = {},
) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: production,
  maxAge: clear ? 0 : SANDBOX_COOKIE_MAX_AGE_SECONDS,
});

/**
 * The `Set-Cookie` value that clears the cookie, for a response built outside `cookies()` (the
 * NextAuth route returns its own Response). Same attributes as `sandboxCookieOptions(.., clear)`.
 */
export const sandboxClearCookieHeader = (production: boolean): string =>
  `${SANDBOX_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${production ? "; Secure" : ""}`;

// NextAuth splits a session cookie over ~4 KB into `session-token.0`, `.1`, ...
const ISSUED_SESSION = /^(__Secure-)?next-auth\.session-token(\.\d+)?=[^;\s]/;

/**
 * Whether a NextAuth response must also clear the sandbox cookie: always on sign-out, and on a
 * sign-in callback that issued a session (so the same user logging in again within 8 h, after the
 * session lapsed or from another device's leftover cookie, starts in real mode). A failed sign-in
 * issues no session and leaves a live one, and its test mode, alone.
 */
export const nextAuthResponseClearsSandbox = (action: string | undefined, setCookies: string[]): boolean => {
  if (action === "signout") return true;
  if (action === "callback") return setCookies.some((cookie) => ISSUED_SESSION.test(cookie));

  return false;
};
