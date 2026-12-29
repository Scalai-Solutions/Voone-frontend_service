import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { changeRequestRole } from "./change-request-guard.ts";
import { pickMemberPatch, testMemberBody, testMemberSchema } from "./test-member-body.ts";

describe("pickMemberPatch", () => {
  it("keeps only the UpdateMemberInput keys", () => {
    assert.deepEqual(
      pickMemberPatch({
        name: "Ana",
        phone: "+34600000000",
        email: null,
        birthDate: "1990-01-01",
        sex: "mujer",
      }),
      {
        name: "Ana",
        phone: "+34600000000",
        email: null,
        birthDate: "1990-01-01",
        sex: "mujer",
      },
    );
  });

  it("drops isTest and every other key the browser invents", () => {
    assert.deepEqual(
      pickMemberPatch({
        name: "Ana",
        isTest: true,
        points: 9999,
        clinicId: "c_2",
        consentMarketing: true,
        consentSource: "x",
        __proto__: { phone: "+34600000000" },
      }),
      { name: "Ana" },
    );
    assert.deepEqual(pickMemberPatch({ isTest: false }), {});
  });

  it("keeps an explicit null (clearing a field) and skips an absent key", () => {
    const picked = pickMemberPatch({ phone: null });

    assert.deepEqual(picked, { phone: null });
    assert.equal("name" in (picked ?? {}), false);
  });

  it("is null for a body that is not a plain object", () => {
    for (const body of [null, undefined, "x", 3, ["name"], true]) {
      assert.equal(pickMemberPatch(body), null);
    }
  });
});

describe("testMemberBody", () => {
  it("always sends isTest true, whatever the parsed value held", () => {
    const body = testMemberBody({
      name: "Ana",
      email: "ana@example.com",
      phone: "+34600000000",
      isTest: false,
    } as Parameters<typeof testMemberBody>[0]);

    assert.equal(body.isTest, true);
  });

  it("carries the allowed fields and drops unknown keys", () => {
    const body = testMemberBody({
      name: "Ana",
      email: "ana@example.com",
      phone: "+34600000000",
      birthDate: "1990-01-01",
      sex: "mujer",
      referralCode: "ABC123",
      clinicId: "c_2",
      consentMarketing: true,
      points: 50,
    } as Parameters<typeof testMemberBody>[0]);

    assert.deepEqual(body, {
      name: "Ana",
      email: "ana@example.com",
      phone: "+34600000000",
      birthDate: "1990-01-01",
      sex: "mujer",
      referralCode: "ABC123",
      isTest: true,
    });
  });

  it("turns blank optional fields into absent ones", () => {
    const body = testMemberBody({
      name: "Ana",
      email: "ana@example.com",
      phone: "",
      birthDate: "",
      referralCode: "",
    });

    assert.equal(JSON.stringify(body), JSON.stringify({ name: "Ana", email: "ana@example.com", isTest: true }));
  });
});

describe("testMemberSchema", () => {
  it("strips unknown keys, so isTest from the browser never reaches testMemberBody", () => {
    const parsed = testMemberSchema.parse({
      name: "Ana",
      email: "ana@example.com",
      isTest: false,
      evil: 1,
    });

    assert.equal("isTest" in parsed, false);
    assert.equal("evil" in parsed, false);
  });

  it("refuses a body without a name or email", () => {
    assert.equal(testMemberSchema.safeParse({ email: "a@b.c" }).success, false);
    assert.equal(testMemberSchema.safeParse({ name: "Ana" }).success, false);
  });

  it("refuses a sex outside the member's options", () => {
    assert.equal(testMemberSchema.safeParse({ name: "Ana", email: "a@b.c", sex: "x" }).success, false);
  });
});

describe("the owner-or-manager role check used by requireOwnerOrManagerSession", () => {
  it("accepts owner and manager; rejects staff and voone_admin", () => {
    assert.equal(changeRequestRole({ role: "owner" }), "owner");
    assert.equal(changeRequestRole({ role: "manager" }), "manager");
    assert.equal(changeRequestRole({ role: "staff" }), null);
    assert.equal(changeRequestRole({ role: "voone_admin" }), null);
  });
});
