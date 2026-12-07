import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { safeCallbackPath } from "./safe-callback-path.ts";

const FALLBACK = "/dashboard";

describe("safeCallbackPath", () => {
  it("keeps a same-origin path, with or without a query and a hash", () => {
    for (const path of [
      "/dashboard",
      "/dashboard/members",
      "/admin/clinics/abc-123",
      "/dashboard/members?tab=active&page=2",
      "/dashboard/settings#team",
      "/dashboard/members?next=//x#a\\b",
      "/",
    ]) {
      assert.equal(safeCallbackPath(path, FALLBACK), path, path);
    }
  });

  it("falls back for a script URL, another origin, or anything that is not a plain path", () => {
    for (const bad of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "//evil.com",
      "/\\evil.com",
      "https://evil.com",
      "http:evil",
      " /x",
      "/\t/evil.com",
      "/\n/evil.com",
      "\\\\evil",
      "/a\\b",
      "dashboard",
      "",
      undefined,
    ]) {
      assert.equal(safeCallbackPath(bad, FALLBACK), FALLBACK, JSON.stringify(bad));
    }
  });

  it("returns the fallback it is given", () => {
    assert.equal(safeCallbackPath("//evil.com", "/admin"), "/admin");
    assert.equal(safeCallbackPath(undefined, "/admin"), "/admin");
  });
});
