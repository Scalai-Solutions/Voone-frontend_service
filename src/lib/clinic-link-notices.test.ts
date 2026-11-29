import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { clinicLinkNotices } from "./clinic-link-notices.ts";

describe("clinic link notices", () => {
  it("says nothing for an active clinic with a live programme", () => {
    assert.deepEqual(clinicLinkNotices(true, [{ status: "ACTIVO" }]), { signup: null, club: null });
  });

  it("warns on both links when the clinic is not active yet", () => {
    const notices = clinicLinkNotices(false, [{ status: "ACTIVO" }]);

    assert.match(notices.signup ?? "", /aún no está activo/);
    assert.equal(notices.club, notices.signup);
  });

  it("warns only on the club page when an active clinic has no live programme", () => {
    for (const programs of [[], [{ status: "BORRADOR" }]]) {
      const notices = clinicLinkNotices(true, programs);

      assert.equal(notices.signup, null);
      assert.match(notices.club ?? "", /Sin programa activo/);
    }
  });

  it("claims nothing about the club page when the programmes could not be loaded", () => {
    assert.deepEqual(clinicLinkNotices(true, null), { signup: null, club: null });
  });
});
