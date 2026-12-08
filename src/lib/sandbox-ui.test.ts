import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { VooneSession } from "./auth-shared.ts";
import {
  GOOGLE_PREVIEW_TEXT,
  SANDBOX_BANNER_TEXT,
  SANDBOX_STALE_TEXT,
  SANDBOX_UNAVAILABLE_TEXT,
  bannerText,
  makeTestMember,
  parseSandboxStatus,
  sandboxErrorMessage,
  sandboxUi,
  type SandboxStatus,
} from "./sandbox-ui.ts";

const session = (over: Partial<VooneSession> = {}): VooneSession => ({
  userId: "user-1",
  role: "owner",
  permissions: [],
  clinicId: "real-clinic-id",
  clinicSlug: "aurea",
  name: "Ana",
  ...over,
});

const sandboxSession = (over: Partial<VooneSession> = {}): VooneSession =>
  session({
    clinicId: "twin-clinic-id",
    clinicSlug: "aurea-prueba",
    sandbox: true,
    realClinicId: "real-clinic-id",
    realClinicSlug: "aurea",
    ...over,
  });

const available: SandboxStatus = { available: true, exists: true, stale: false };
const unavailable: SandboxStatus = { available: false, exists: false, stale: false };

describe("sandboxUi: showToggle (real session x role x availability)", () => {
  const roles = ["owner", "manager", "staff", "voone_admin"] as const;
  const statuses: Array<[string, SandboxStatus | null]> = [
    ["available", available],
    ["unavailable", unavailable],
    ["no status", null],
  ];

  for (const role of roles) {
    for (const [label, status] of statuses) {
      const expected = (role === "owner" || role === "manager") && label === "available";

      it(`real ${role}, ${label}: ${expected}`, () => {
        assert.equal(sandboxUi(session({ role }), status).showToggle, expected);
      });
    }
  }

  for (const role of roles) {
    it(`a sandbox ${role} never sees the toggle, even when available`, () => {
      assert.equal(sandboxUi(sandboxSession({ role }), available).showToggle, false);
    });
  }

  it("a status that says available but not strictly true is not available", () => {
    assert.equal(sandboxUi(session(), { available: "yes" } as unknown as SandboxStatus).showToggle, false);
  });
});

describe("sandboxUi: the banner and every hidden surface follow the session only", () => {
  it("a real session hides nothing and shows no banner", () => {
    const ui = sandboxUi(session(), available);

    assert.equal(ui.showBanner, false);
    assert.equal(ui.hideBilling, false);
    assert.equal(ui.hideTeam, false);
    assert.equal(ui.hidePassword, false);
    assert.equal(ui.hidePublicLinks, false);
    assert.equal(ui.hideVooneTickets, false);
    assert.equal(ui.hideDeactivation, false);
  });

  for (const status of [available, unavailable, null]) {
    it(`a sandbox session hides all of it whatever the status (${JSON.stringify(status)})`, () => {
      const ui = sandboxUi(sandboxSession(), status);

      assert.equal(ui.showBanner, true);
      assert.equal(ui.hideBilling, true);
      assert.equal(ui.hideTeam, true);
      assert.equal(ui.hidePassword, true);
      assert.equal(ui.hidePublicLinks, true);
      assert.equal(ui.hideVooneTickets, true);
      assert.equal(ui.hideDeactivation, true);
    });
  }

  it("a manager in a sandbox is treated like an owner in a sandbox", () => {
    assert.deepEqual(sandboxUi(sandboxSession({ role: "manager" }), null), sandboxUi(sandboxSession(), null));
  });

  it("an undefined sandbox flag is a real session", () => {
    assert.equal(sandboxUi(session({ sandbox: undefined }), null).showBanner, false);
  });
});

describe("sandboxUi: tourScope", () => {
  it("is the clinic id of the session, so the real and the twin progress never share a key", () => {
    assert.equal(sandboxUi(session(), null).tourScope, "real-clinic-id");
    assert.equal(sandboxUi(sandboxSession(), null).tourScope, "twin-clinic-id");
    assert.notEqual(sandboxUi(session(), null).tourScope, sandboxUi(sandboxSession(), null).tourScope);
  });

  it("only a real session reads the legacy (user-only) key as a fallback", () => {
    assert.equal(sandboxUi(session(), null).tourReadsLegacy, true);
    assert.equal(sandboxUi(sandboxSession(), null).tourReadsLegacy, false);
  });
});

describe("bannerText", () => {
  const base = { sandbox: true, stale: false, notice: null, loopError: null };

  it("a sandbox page says the normal line", () => {
    assert.deepEqual(bannerText(base), { kind: "normal", text: SANDBOX_BANNER_TEXT });
    assert.match(SANDBOX_BANNER_TEXT, /Modo prueba: nada de esto afecta a tu negocio/);
  });

  it("a stale twin says reinicia", () => {
    assert.deepEqual(bannerText({ ...base, stale: true }), { kind: "stale", text: SANDBOX_STALE_TEXT });
    assert.equal(SANDBOX_STALE_TEXT, "Tu programa ha cambiado: reinicia para verlo");
  });

  it("the one-time notice wins over stale and normal", () => {
    assert.deepEqual(bannerText({ ...base, stale: true, notice: "Cambió." }), { kind: "notice", text: "Cambió." });
  });

  it("the loop error wins over everything", () => {
    assert.deepEqual(bannerText({ ...base, stale: true, notice: "n", loopError: "bucle" }), {
      kind: "loop",
      text: "bucle",
    });
  });

  it("a real page shows nothing, unless there is a notice or a loop error to tell", () => {
    const real = { ...base, sandbox: false };

    assert.equal(bannerText(real), null);
    assert.equal(bannerText({ ...real, stale: true }), null);
    assert.deepEqual(bannerText({ ...real, notice: "n" }), { kind: "notice", text: "n" });
    assert.deepEqual(bannerText({ ...real, loopError: "e" }), { kind: "loop", text: "e" });
  });

  it("an empty notice is no notice", () => {
    assert.deepEqual(bannerText({ ...base, notice: "" }), { kind: "normal", text: SANDBOX_BANNER_TEXT });
  });
});

describe("parseSandboxStatus", () => {
  it("reads the backend body", () => {
    assert.deepEqual(parseSandboxStatus({ available: true, exists: true, stale: true, twin: { id: "t", slug: "s" } }), {
      available: true,
      exists: true,
      stale: true,
    });
  });

  it("missing flags are false, never true", () => {
    assert.deepEqual(parseSandboxStatus({ available: true }), { available: true, exists: false, stale: false });
  });

  it("anything that is not a plain object is null", () => {
    for (const value of [null, undefined, "x", 3, [], [{ available: true }]]) {
      assert.equal(parseSandboxStatus(value), null);
    }
  });

  it("non-boolean flags count as false", () => {
    assert.deepEqual(parseSandboxStatus({ available: "true", exists: 1, stale: "yes" }), {
      available: false,
      exists: false,
      stale: false,
    });
  });
});

describe("sandboxErrorMessage", () => {
  it("prefers the backend's Spanish message", () => {
    assert.equal(sandboxErrorMessage(403, "SANDBOX_ACTION_BLOCKED", "No disponible en modo prueba."), "No disponible en modo prueba.");
  });

  it("falls back by code when there is no message", () => {
    assert.match(sandboxErrorMessage(503, "SANDBOX_DISABLED"), /no está disponible/i);
    assert.match(sandboxErrorMessage(403, "SANDBOX_FORBIDDEN"), /propietari|responsable/i);
    assert.match(sandboxErrorMessage(404, "SANDBOX_NOT_FOUND"), /no existe|todavía/i);
  });

  it("falls back to a generic Spanish line", () => {
    assert.match(sandboxErrorMessage(500), /Inténtalo de nuevo/);
    assert.match(sandboxErrorMessage(undefined, undefined, ""), /Inténtalo de nuevo/);
  });

  it("exports the short unavailable line the hidden surfaces show", () => {
    assert.equal(SANDBOX_UNAVAILABLE_TEXT, "No disponible en modo prueba");
  });
});

describe("GOOGLE_PREVIEW_TEXT", () => {
  it("is the agreed note", () => {
    assert.equal(GOOGLE_PREVIEW_TEXT, "Vista previa de Google: en modo prueba solo se emite el pase de Apple por ahora.");
  });
});

describe("makeTestMember", () => {
  const SEED = 1_800_000_000_000_123;

  it("is plausible and Spanish", () => {
    const member = makeTestMember(17, SEED);

    assert.equal(member.name, "Prueba Cliente 17");
    assert.equal(member.email, `prueba+17-${SEED.toString(36)}@example.test`);
    assert.match(member.phone, /^\+34[67]\d{8}$/);
  });

  it("is deterministic for the same n and seed", () => {
    assert.deepEqual(makeTestMember(5, SEED), makeTestMember(5, SEED));
  });

  it("the same n with another seed is another member (email and phone), so a reused number never answers as an existing one", () => {
    const a = makeTestMember(3, SEED);
    const b = makeTestMember(3, SEED + 1);

    assert.equal(a.name, b.name);
    assert.notEqual(a.email, b.email);
    assert.notEqual(a.phone, b.phone);
  });

  it("10000 consecutive seeds give 10000 different emails and phones, every phone a Spanish mobile", () => {
    const emails = new Set<string>();
    const phones = new Set<string>();

    for (let i = 0; i < 10_000; i += 1) {
      const member = makeTestMember(1, SEED + i);

      assert.match(member.phone, /^\+34[67]\d{8}$/, `phone of seed +${i}`);
      assert.match(member.email, /^prueba\+1-[0-9a-z]+@example\.test$/, `email of seed +${i}`);
      emails.add(member.email);
      phones.add(member.phone);
    }

    assert.equal(emails.size, 10_000);
    assert.equal(phones.size, 10_000);
  });

  it("names stay unique and within the backend's limit for every n up to 10000", () => {
    const names = new Set<string>();

    for (let n = 1; n <= 10_000; n += 1) {
      const member = makeTestMember(n, SEED);

      assert.ok(member.name.length >= 2 && member.name.length <= 64, `name of ${n}`);
      names.add(member.name);
    }

    assert.equal(names.size, 10_000);
  });

  it("refuses a number that is not a positive integer", () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => makeTestMember(bad, SEED), RangeError);
    }
  });

  it("refuses a seed that is not a non-negative safe integer", () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 2]) {
      assert.throws(() => makeTestMember(1, bad), RangeError);
    }
  });
});
