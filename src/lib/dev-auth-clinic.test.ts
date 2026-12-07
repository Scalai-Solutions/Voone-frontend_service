import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DEV_SEED_CLINIC, envLoginClinic } from "./dev-auth-clinic.ts";

describe("envLoginClinic (the env-configured clinic login)", () => {
  it("carries no clinic when VOONE_DEV_AUTH_CLINIC_ID is unset, so requireStaffSession refuses it", () => {
    assert.deepEqual(envLoginClinic({}), { clinicId: "", clinicSlug: "" });
    assert.deepEqual(envLoginClinic({ VOONE_DEV_AUTH_CLINIC_SLUG: "aurea" }), {
      clinicId: "",
      clinicSlug: "",
    });
  });

  it("treats a blank id as unset", () => {
    assert.deepEqual(
      envLoginClinic({ VOONE_DEV_AUTH_CLINIC_ID: "  ", VOONE_DEV_AUTH_CLINIC_SLUG: "aurea" }),
      { clinicId: "", clinicSlug: "" },
    );
  });

  it("never invents the old placeholder id", () => {
    assert.notEqual(envLoginClinic({ VOONE_DEV_AUTH_CLINIC_SLUG: "aurea" }).clinicId, "clinic-aurea");
  });

  it("uses a configured id and slug as they are", () => {
    assert.deepEqual(
      envLoginClinic({ VOONE_DEV_AUTH_CLINIC_ID: "abc-123", VOONE_DEV_AUTH_CLINIC_SLUG: "mi-centro" }),
      { clinicId: "abc-123", clinicSlug: "mi-centro" },
    );
  });

  it("requires the slug too: an id without a slug is no clinic session", () => {
    assert.deepEqual(envLoginClinic({ VOONE_DEV_AUTH_CLINIC_ID: "abc-123" }), {
      clinicId: "",
      clinicSlug: "",
    });
  });
});

describe("DEV_SEED_CLINIC (the mock session's clinic)", () => {
  it("is the backend seed's aurea clinic: its id is the one behind its slug", () => {
    assert.deepEqual(DEV_SEED_CLINIC, {
      clinicId: "00000000-0000-4000-8000-0000000a0001",
      clinicSlug: "aurea",
    });
  });
});
