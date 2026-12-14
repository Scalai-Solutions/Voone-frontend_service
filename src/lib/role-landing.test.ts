import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { landingPathFor, roleCallbackPath } from "./role-landing.ts";

describe("landingPathFor", () => {
  it("sends Voone staff to /admin and every clinic role to /dashboard", () => {
    assert.equal(landingPathFor("voone_admin"), "/admin");
    for (const role of ["owner", "manager", "staff"] as const) {
      assert.equal(landingPathFor(role), "/dashboard");
    }
  });
});

describe("roleCallbackPath", () => {
  it("drops an /admin callback for a clinic role, so the login never ends on the admin-only panel", () => {
    assert.equal(roleCallbackPath("/admin", "owner"), "/dashboard");
    assert.equal(roleCallbackPath("/admin/clinics/abc", "manager"), "/dashboard");
  });

  it("drops a /dashboard callback for Voone staff", () => {
    assert.equal(roleCallbackPath("/dashboard/members", "voone_admin"), "/admin");
  });

  it("keeps a callback the role can open", () => {
    assert.equal(roleCallbackPath("/dashboard/members?tab=a", "owner"), "/dashboard/members?tab=a");
    assert.equal(roleCallbackPath("/admin/clinics", "voone_admin"), "/admin/clinics");
  });

  it("does not mistake /administrator or /dashboards for those areas", () => {
    assert.equal(roleCallbackPath("/administrator", "owner"), "/administrator");
  });

  it("falls back for a missing or unsafe callback", () => {
    assert.equal(roleCallbackPath(undefined, "owner"), "/dashboard");
    assert.equal(roleCallbackPath("//evil.example", "voone_admin"), "/admin");
    assert.equal(roleCallbackPath("javascript:alert(1)", "owner"), "/dashboard");
  });
});
