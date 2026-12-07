import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";

import {
  SANDBOX_COOKIE_CLOCK_SKEW_MS,
  SANDBOX_COOKIE_MAX_AGE_SECONDS,
  SANDBOX_COOKIE_NAME,
  nextAuthResponseClearsSandbox,
  sandboxClearCookieHeader,
  sandboxCookieOptions,
  signSandboxCookie,
  verifySandboxCookie,
  type SandboxCookiePayload,
} from "./sandbox-cookie.ts";

const SECRET = "test-nextauth-secret";
const NOW = 1_800_000_000_000;

const payload = (over: Partial<SandboxCookiePayload> = {}): SandboxCookiePayload => ({
  userId: "user-1",
  realClinicId: "real-clinic-id",
  twinId: "twin-clinic-id",
  twinSlug: "aurea-prueba",
  expiresAt: NOW + SANDBOX_COOKIE_MAX_AGE_SECONDS * 1000,
  ...over,
});

const b64url = (text: string) => Buffer.from(text, "utf8").toString("base64url");

describe("sandbox cookie constants", () => {
  it("uses the agreed name and an 8 h lifetime", () => {
    assert.equal(SANDBOX_COOKIE_NAME, "voone_sandbox");
    assert.equal(SANDBOX_COOKIE_MAX_AGE_SECONDS, 8 * 60 * 60);
  });
});

describe("sandboxCookieOptions", () => {
  it("is HttpOnly, SameSite=Lax, Path=/ and 8 h, Secure only in production", () => {
    assert.deepEqual(sandboxCookieOptions(true), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: true,
      maxAge: 8 * 60 * 60,
    });
    assert.equal(sandboxCookieOptions(false).secure, false);
  });

  it("clears with the same attributes and no lifetime", () => {
    assert.deepEqual(sandboxCookieOptions(true, { clear: true }), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: true,
      maxAge: 0,
    });
  });
});

describe("signSandboxCookie / verifySandboxCookie", () => {
  it("round trips a payload", () => {
    const value = signSandboxCookie(payload(), SECRET);

    assert.deepEqual(verifySandboxCookie(value, SECRET, NOW), payload());
  });

  it("is a base64url payload and a base64url signature joined by a dot", () => {
    const value = signSandboxCookie(payload(), SECRET);
    const [body, signature, ...rest] = value.split(".");

    assert.equal(rest.length, 0);
    assert.match(body, /^[A-Za-z0-9_-]+$/);
    assert.match(signature, /^[A-Za-z0-9_-]+$/);
    assert.deepEqual(JSON.parse(Buffer.from(body, "base64url").toString("utf8")), payload());
  });

  it("rejects a tampered payload (twin swapped, signature kept)", () => {
    const value = signSandboxCookie(payload(), SECRET);
    const signature = value.split(".")[1];
    const forged = `${b64url(JSON.stringify(payload({ twinId: "other-twin" })))}.${signature}`;

    assert.equal(verifySandboxCookie(forged, SECRET, NOW), null);
  });

  it("rejects a tampered signature", () => {
    const value = signSandboxCookie(payload(), SECRET);
    const [body, signature] = value.split(".");
    const flipped = signature.startsWith("A") ? `B${signature.slice(1)}` : `A${signature.slice(1)}`;

    assert.equal(verifySandboxCookie(`${body}.${flipped}`, SECRET, NOW), null);
  });

  it("rejects an expired cookie", () => {
    const value = signSandboxCookie(payload({ expiresAt: NOW - 1 }), SECRET);

    assert.equal(verifySandboxCookie(value, SECRET, NOW), null);
    assert.equal(
      verifySandboxCookie(signSandboxCookie(payload({ expiresAt: NOW }), SECRET), SECRET, NOW),
      null,
    );
  });

  it("rejects a cookie that claims to live longer than 8 h (beyond the clock-skew allowance)", () => {
    const value = signSandboxCookie(
      payload({ expiresAt: NOW + SANDBOX_COOKIE_MAX_AGE_SECONDS * 1000 + 120_000 }),
      SECRET,
    );

    assert.equal(verifySandboxCookie(value, SECRET, NOW), null);
  });

  it("accepts a fresh cookie from an issuer whose clock is up to a minute ahead", () => {
    const fresh = payload({ expiresAt: NOW + SANDBOX_COOKIE_MAX_AGE_SECONDS * 1000 + 30_000 });

    assert.equal(SANDBOX_COOKIE_CLOCK_SKEW_MS, 60_000);
    assert.deepEqual(verifySandboxCookie(signSandboxCookie(fresh, SECRET), SECRET, NOW), fresh);
  });

  it("rejects a cookie signed with another secret", () => {
    const value = signSandboxCookie(payload(), "another-secret");

    assert.equal(verifySandboxCookie(value, SECRET, NOW), null);
  });

  it("rejects everything when the secret is empty", () => {
    assert.throws(() => signSandboxCookie(payload(), ""));
    const value = signSandboxCookie(payload(), SECRET);

    assert.equal(verifySandboxCookie(value, "", NOW), null);
  });

  it("rejects truncated, empty and malformed values", () => {
    const value = signSandboxCookie(payload(), SECRET);

    for (const bad of [
      "",
      ".",
      value.slice(0, -3),
      value.split(".")[0],
      `${value}.extra`,
      "not-a-cookie",
      `${b64url("not json")}.abc`,
    ]) {
      assert.equal(verifySandboxCookie(bad, SECRET, NOW), null, `accepted ${JSON.stringify(bad)}`);
    }
    assert.equal(verifySandboxCookie(undefined, SECRET, NOW), null);
  });

  it("rejects a correctly signed payload with missing or mistyped fields", () => {
    const sign = (body: string) =>
      `${b64url(body)}.${createHmac("sha256", SECRET).update(b64url(body)).digest("base64url")}`;

    for (const body of [
      JSON.stringify({ ...payload(), twinSlug: undefined }),
      JSON.stringify({ ...payload(), userId: "" }),
      JSON.stringify({ ...payload(), expiresAt: "soon" }),
      JSON.stringify([payload()]),
      "null",
    ]) {
      assert.equal(verifySandboxCookie(sign(body), SECRET, NOW), null, `accepted ${body}`);
    }
  });
});

describe("clearing the cookie on the NextAuth routes", () => {
  it("the clearing header replaces the cookie with the same attributes and no lifetime", () => {
    assert.equal(
      sandboxClearCookieHeader(true),
      "voone_sandbox=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure",
    );
    assert.equal(sandboxClearCookieHeader(false), "voone_sandbox=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
  });

  it("signing out always clears it", () => {
    assert.equal(nextAuthResponseClearsSandbox("signout", []), true);
  });

  it("a sign-in clears it only when it issued a session (a failed attempt leaves a live session alone)", () => {
    const issued = "next-auth.session-token=eyJabc; Path=/; HttpOnly; SameSite=Lax";
    const issuedSecure = "__Secure-next-auth.session-token=eyJabc; Path=/; HttpOnly; Secure";

    assert.equal(nextAuthResponseClearsSandbox("callback", [issued]), true);
    assert.equal(nextAuthResponseClearsSandbox("callback", ["next-auth.csrf-token=x; Path=/", issuedSecure]), true);
    assert.equal(nextAuthResponseClearsSandbox("callback", []), false);
    assert.equal(nextAuthResponseClearsSandbox("callback", ["next-auth.session-token.0=; Path=/; Max-Age=0"]), false);
    assert.equal(nextAuthResponseClearsSandbox("callback", ["next-auth.session-token=; Path=/; Max-Age=0"]), false);
  });

  it("a sign-in whose session is chunked (a JWT over ~4 KB) clears it too", () => {
    assert.equal(nextAuthResponseClearsSandbox("callback", ["next-auth.session-token.0=eyJabc; Path=/; HttpOnly"]), true);
    assert.equal(
      nextAuthResponseClearsSandbox("callback", ["__Secure-next-auth.session-token.1=def; Path=/; Secure"]),
      true,
    );
  });

  it("no other NextAuth action touches it", () => {
    for (const action of ["session", "csrf", "providers", "signin", "error", undefined]) {
      assert.equal(nextAuthResponseClearsSandbox(action, ["next-auth.session-token=eyJabc; Path=/"]), false, String(action));
    }
  });
});
