import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Member } from "./api-client.ts";
import { MetricsMembersError, fetchMetricsMembers, METRICS_PAGE_SIZE } from "./metrics-members.ts";

const member = (id: string, isTest = false): Member => ({
  id,
  name: id,
  code: null,
  identity: "x",
  isTest,
  templateId: "t",
  templateName: "Club",
  points: 1,
  moneySpent: 0,
  lastVisitedAt: null,
  tier: "Bronce",
  walletStatus: { apple: "not_added", google: "not_added" },
  history: [],
});

const page = (members: Member[], realCount: number | null) =>
  Response.json(members, { headers: realCount === null ? {} : { "X-Real-Count": String(realCount) } });

describe("fetchMetricsMembers", () => {
  it("asks the backend for real members only, in its largest pages, for the clinic slug", async () => {
    const paths: string[] = [];
    const result = await fetchMetricsMembers("clinica ñ", async (path) => {
      paths.push(path);
      return page([member("a")], 1);
    });
    const url = new URL(paths[0], "http://x");

    assert.equal(paths.length, 1);
    assert.equal(url.pathname, "/v1/clinics/clinica%20%C3%B1/members");
    assert.equal(url.searchParams.get("kind"), "real");
    assert.equal(url.searchParams.get("limit"), String(METRICS_PAGE_SIZE));
    assert.equal(url.searchParams.get("offset"), "0");
    assert.deepEqual(result.members.map((m) => m.id), ["a"]);
  });

  it("takes the total from X-Real-Count, not from the rows it read", async () => {
    const result = await fetchMetricsMembers("c", async () => page([member("a"), member("b")], 340));

    assert.equal(result.realCount, 340);
  });

  it("reads null when the header is missing or not a count", async () => {
    assert.equal((await fetchMetricsMembers("c", async () => page([member("a")], null))).realCount, null);

    const odd = await fetchMetricsMembers("c", async () =>
      Response.json([member("a")], { headers: { "X-Real-Count": "many" } }),
    );

    assert.equal(odd.realCount, null);
  });

  it("reads every page until a short one", async () => {
    const offsets: string[] = [];
    const full = Array.from({ length: METRICS_PAGE_SIZE }, (_, i) => member(`m${i}`));
    const result = await fetchMetricsMembers("c", async (path) => {
      const offset = new URL(path, "http://x").searchParams.get("offset") ?? "";

      offsets.push(offset);

      return offset === "0" ? page(full, METRICS_PAGE_SIZE + 1) : page([member("last")], METRICS_PAGE_SIZE + 1);
    });

    assert.deepEqual(offsets, ["0", String(METRICS_PAGE_SIZE)]);
    assert.equal(result.members.length, METRICS_PAGE_SIZE + 1);
    assert.equal(result.realCount, METRICS_PAGE_SIZE + 1);
  });

  it("counts a member once when a page repeats an id from an earlier page", async () => {
    const full = Array.from({ length: METRICS_PAGE_SIZE }, (_, i) => member(`m${i}`));
    const result = await fetchMetricsMembers("c", async (path) => {
      const offset = new URL(path, "http://x").searchParams.get("offset");

      // The list shifted between pages: the second page starts with a member already read.
      return offset === "0" ? page(full, 201) : page([member("m199"), member("last")], 201);
    });

    assert.equal(result.members.length, METRICS_PAGE_SIZE + 1);
    assert.deepEqual(result.members.slice(-2).map((m) => m.id), ["m199", "last"]);
  });

  it("drops a test member a backend returned anyway", async () => {
    const result = await fetchMetricsMembers("c", async () => page([member("a"), member("t", true)], 1));

    assert.deepEqual(result.members.map((m) => m.id), ["a"]);
  });

  it("stops at the page cap instead of looping on a backend that never answers a short page", async () => {
    const full = Array.from({ length: METRICS_PAGE_SIZE }, (_, i) => member(`m${i}`));
    let calls = 0;

    await fetchMetricsMembers("c", async () => {
      calls += 1;
      return page(full, 99_999);
    });

    assert.ok(calls <= 50, `made ${calls} calls`);
  });

  it("throws with the status and the backend's message when a call fails", async () => {
    await assert.rejects(
      fetchMetricsMembers("c", async () => Response.json({ code: "FORBIDDEN", message: "No" }, { status: 403 })),
      (error: unknown) =>
        error instanceof MetricsMembersError && error.status === 403 && error.code === "FORBIDDEN" && error.detail === "No",
    );
  });
});
