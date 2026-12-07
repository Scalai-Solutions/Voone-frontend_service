import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { VooneSession } from "./auth-shared.ts";
import { SANDBOX_COOKIE_MAX_AGE_SECONDS, signSandboxCookie, verifySandboxCookie, type SandboxCookiePayload } from "./sandbox-cookie.ts";
import { clinicScope, overlaySandbox, realClinicContext, sandboxActionRefusal } from "./sandbox-session.ts";
import { staffHeaders } from "./staff-headers.ts";

const SECRET = "test-nextauth-secret";
const NOW = 1_800_000_000_000;

const realSession = (over: Partial<VooneSession> = {}): VooneSession => ({
  userId: "user-1",
  role: "owner",
  permissions: [],
  clinicId: "real-clinic-id",
  clinicSlug: "aurea",
  name: "Ana",
  email: "ana@aurea.es",
  ...over,
});

const adminSession = (): VooneSession => ({
  userId: "configured-admin",
  role: "voone_admin",
  permissions: [],
  clinicId: "",
  clinicSlug: "",
  name: "Administrador Voone",
});

const payload = (over: Partial<SandboxCookiePayload> = {}): SandboxCookiePayload => ({
  userId: "user-1",
  realClinicId: "real-clinic-id",
  twinId: "twin-clinic-id",
  twinSlug: "aurea-prueba",
  expiresAt: NOW + SANDBOX_COOKIE_MAX_AGE_SECONDS * 1000,
  ...over,
});

/** What getCurrentSession does: verify, then overlay; an invalid cookie overlays nothing. */
const resolve = (session: VooneSession, cookie: string | undefined, secret = SECRET) => {
  const verified = verifySandboxCookie(cookie, secret, NOW);

  return verified ? overlaySandbox(session, verified) : session;
};

describe("overlaySandbox", () => {
  it("swaps in the twin and keeps the real ids", () => {
    const overlaid = overlaySandbox(realSession(), payload());

    assert.deepEqual(overlaid, {
      ...realSession(),
      clinicId: "twin-clinic-id",
      clinicSlug: "aurea-prueba",
      sandbox: true,
      realClinicId: "real-clinic-id",
      realClinicSlug: "aurea",
    });
  });

  it("applies to a manager", () => {
    assert.equal(overlaySandbox(realSession({ role: "manager" }), payload()).sandbox, true);
  });

  it("never applies to a staff-role or admin session", () => {
    const staff = realSession({ role: "staff" });

    assert.deepEqual(overlaySandbox(staff, payload()), staff);
    const admin = adminSession();

    assert.deepEqual(overlaySandbox(admin, payload({ userId: admin.userId, realClinicId: "" })), admin);
  });

  it("ignores a cookie issued to another user", () => {
    assert.deepEqual(overlaySandbox(realSession(), payload({ userId: "user-2" })), realSession());
  });

  it("ignores a cookie for another real clinic", () => {
    assert.deepEqual(
      overlaySandbox(realSession(), payload({ realClinicId: "other-clinic" })),
      realSession(),
    );
  });

  it("does not stack on a session that is already a sandbox", () => {
    const once = overlaySandbox(realSession(), payload());

    assert.deepEqual(overlaySandbox(once, payload({ realClinicId: "twin-clinic-id" })), once);
  });
});

describe("cookie + overlay (getCurrentSession's decision)", () => {
  const good = signSandboxCookie(payload(), SECRET);
  const [body, signature] = good.split(".");

  it("overlays a valid cookie", () => {
    assert.equal(resolve(realSession(), good).clinicId, "twin-clinic-id");
  });

  for (const [label, cookie, secret] of [
    ["no cookie", undefined, SECRET],
    ["empty string", "", SECRET],
    ["truncated", good.slice(0, good.length - 5), SECRET],
    ["tampered payload", `${Buffer.from(JSON.stringify(payload({ twinId: "x" }))).toString("base64url")}.${signature}`, SECRET],
    ["tampered signature", `${body}.${signature.split("").reverse().join("")}`, SECRET],
    ["expired", signSandboxCookie(payload({ expiresAt: NOW - 1000 }), SECRET), SECRET],
    ["wrong secret", signSandboxCookie(payload(), "other-secret"), SECRET],
    ["missing secret", good, ""],
    ["wrong user", signSandboxCookie(payload({ userId: "user-2" }), SECRET), SECRET],
    ["wrong real clinic", signSandboxCookie(payload({ realClinicId: "other" }), SECRET), SECRET],
  ] as const) {
    it(`leaves the session on the REAL clinic for: ${label}`, () => {
      assert.deepEqual(resolve(realSession(), cookie, secret), realSession());
    });
  }
});

describe("clinicScope", () => {
  it("is the session's clinic, without the sandbox flag, for a real session", () => {
    assert.deepEqual(clinicScope(realSession()), { clinicId: "real-clinic-id", sandbox: false });
  });

  it("is the twin, with the sandbox flag, for a sandbox session", () => {
    assert.deepEqual(clinicScope(overlaySandbox(realSession(), payload())), {
      clinicId: "twin-clinic-id",
      sandbox: true,
    });
  });

  it("is nothing for an admin session or no session", () => {
    assert.equal(clinicScope(adminSession()), undefined);
    assert.equal(clinicScope(null), undefined);
  });

  it("takes only the session: request-shaped fields cannot change the clinic", () => {
    assert.equal(clinicScope.length, 1);
    const polluted = {
      ...realSession(),
      body: { clinicId: "attacker" },
      query: { clinicId: "attacker", sandbox: "1" },
      twinId: "attacker",
    } as VooneSession;

    assert.deepEqual(clinicScope(polluted), { clinicId: "real-clinic-id", sandbox: false });
  });
});

describe("realClinicContext", () => {
  it("is the session's clinic for a real session", () => {
    assert.deepEqual(realClinicContext(realSession()), { clinicId: "real-clinic-id", clinicSlug: "aurea" });
  });

  it("is the real clinic, not the twin, for a sandbox session", () => {
    assert.deepEqual(realClinicContext(overlaySandbox(realSession(), payload())), {
      clinicId: "real-clinic-id",
      clinicSlug: "aurea",
    });
  });

  it("refuses a sandbox session that lost its real ids, and an admin session", () => {
    assert.equal(
      realClinicContext({ ...realSession(), clinicId: "twin", sandbox: true }),
      null,
    );
    assert.equal(realClinicContext(adminSession()), null);
    assert.equal(realClinicContext(null), null);
  });
});

describe("staffHeaders with a clinic scope", () => {
  it("always sends the clinic id, and no sandbox header, for a real session", () => {
    const headers = staffHeaders({ key: "k", scope: clinicScope(realSession()) });

    assert.equal(headers["x-voone-clinic-id"], "real-clinic-id");
    assert.equal("x-voone-sandbox" in headers, false);
  });

  it("sends the twin's id and the sandbox header for a sandbox session", () => {
    const headers = staffHeaders({ key: "k", scope: clinicScope(overlaySandbox(realSession(), payload())) });

    assert.equal(headers["x-voone-clinic-id"], "twin-clinic-id");
    assert.equal(headers["x-voone-sandbox"], "1");
  });

  it("does not let extra override either header for a clinic session", () => {
    const real = staffHeaders({
      scope: clinicScope(realSession()),
      extra: { "X-Voone-Clinic-Id": "attacker", "x-voone-sandbox": "1" },
    });

    assert.equal(real["x-voone-clinic-id"], "real-clinic-id");
    assert.equal(Object.keys(real).filter((k) => k.toLowerCase() === "x-voone-clinic-id").length, 1);
    assert.equal(Object.keys(real).some((k) => k.toLowerCase() === "x-voone-sandbox"), false);

    const sandbox = staffHeaders({
      scope: clinicScope(overlaySandbox(realSession(), payload())),
      extra: { "x-voone-clinic-id": "real-clinic-id", "X-Voone-Sandbox": "0" },
    });

    assert.equal(sandbox["x-voone-clinic-id"], "twin-clinic-id");
    assert.equal(sandbox["x-voone-sandbox"], "1");
    assert.equal(Object.keys(sandbox).filter((k) => k.toLowerCase().startsWith("x-voone-")).length, 2);
  });

  it("leaves an admin session's headers exactly as before", () => {
    const extra = { "x-voone-clinic-id": "target-clinic", "x-actor-role": "voone_admin" };

    assert.deepEqual(staffHeaders({ key: "k", scope: clinicScope(adminSession()), extra }), {
      "Content-Type": "application/json",
      "x-voone-clinic-id": "target-clinic",
      "x-actor-role": "voone_admin",
      "x-voone-staff-key": "k",
    });
    assert.deepEqual(
      staffHeaders({ key: "k", scope: clinicScope(adminSession()), extra }),
      staffHeaders({ key: "k", extra }),
    );
  });
});

describe("sandboxActionRefusal", () => {
  it("refuses a sandbox session with 403 SANDBOX_ACTION_BLOCKED", async () => {
    const response = sandboxActionRefusal({ ...realSession(), sandbox: true });

    assert.ok(response);
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), {
      code: "SANDBOX_ACTION_BLOCKED",
      message: "No disponible en modo prueba.",
    });
  });

  it("lets a real session through", () => {
    assert.equal(sandboxActionRefusal(realSession()), null);
    assert.equal(sandboxActionRefusal(realSession({ sandbox: false })), null);
  });
});
