import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

/**
 * Source-level wiring checks. The route handlers import `server-only` modules, so node:test
 * cannot load them; these read the files and assert that the guard and the field whitelists are
 * actually called where the test-member rules need them, so removing one fails a test.
 */

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** The text of one exported route handler (from its declaration to the next one or the end). */
const handler = (source: string, method: string): string => {
  const start = source.indexOf(`export async function ${method}(`);

  assert.notEqual(start, -1, `no ${method} handler`);

  const next = source.indexOf("export async function ", start + 1);

  return source.slice(start, next === -1 ? undefined : next);
};

describe("test member wiring", () => {
  it("POST /api/staff/members is owner/manager only and builds its body with testMemberBody", () => {
    const post = handler(read("src/app/api/staff/members/route.ts"), "POST");

    assert.match(post, /await requireOwnerOrManagerSession\(request\)/);
    assert.doesNotMatch(post, /requirePermission\(/);
    assert.match(post, /testMemberSchema\.safeParse\(/);
    assert.match(post, /JSON\.stringify\(testMemberBody\(parsed\.data\)\)/);
  });

  it("the clinic member PATCH forwards only pickMemberPatch's fields", () => {
    const patch = handler(read("src/app/api/staff/members/[memberId]/route.ts"), "PATCH");

    assert.match(patch, /pickMemberPatch\(/);
    assert.match(patch, /JSON\.stringify\(picked\)/);
    assert.doesNotMatch(patch, /request\.json\(\)[^;]*JSON\.stringify|body:\s*await request/);
  });

  it("the admin per-clinic member PATCH forwards only pickMemberPatch's fields", () => {
    const source = read("src/app/api/admin/clinics/[clinicId]/staff/[...path]/route.ts");

    assert.match(source, /isMemberPatchPath\(path, request\.method\)/);
    assert.match(source, /pickMemberPatch\(parsed\.value\)/);
    assert.match(source, /body = JSON\.stringify\(picked\)/);
  });

  it("forwardResponse passes X-Real-Count and X-Test-Count through with X-Total-Count", () => {
    const source = read("src/lib/staff-api.ts");
    const list = /const FORWARDED_HEADERS = \[([^\]]*)\]/.exec(source)?.[1] ?? "";

    for (const name of ["X-Total-Count", "X-Real-Count", "X-Test-Count"]) {
      assert.ok(list.includes(`"${name}"`), `${name} is not forwarded`);
    }
  });

  it("the members screen always shows the Todos / Reales / Test switch", () => {
    const table = read("src/components/dashboard/members-table.tsx");

    assert.doesNotMatch(table, /showKinds/);
    assert.match(table, /MEMBER_KINDS\.map\(/);
  });

  it("the send screen targets the test-only audience through a segment send, and only the all-members audience personalises by name", () => {
    const page = read("src/components/dashboard/communications-page-client.tsx");

    assert.match(page, /segmentCriteriaFor\(\s*audience,\s*savedAudiences,\s*testMemberCount/);
    assert.match(page, /sendSegmentNotification\(\s*clinic\.id,\s*\{ \.\.\.input, segment: criteria \}/);
    assert.match(page, /audience === allMembersAudience && usesName\(title, body\)/);
    assert.match(page, /Ese segmento ya no existe/);
  });
});
