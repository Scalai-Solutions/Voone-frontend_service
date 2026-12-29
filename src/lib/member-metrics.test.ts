import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Member } from "./api-client.ts";
import { buildMetrics } from "./member-metrics.ts";

const member = (over: Partial<Member> & { id: string }): Member => ({
  name: `Member ${over.id}`,
  code: null,
  identity: "+34600000000",
  templateId: "t1",
  templateName: "Club",
  points: 0,
  moneySpent: 0,
  lastVisitedAt: null,
  tier: "Bronce",
  walletStatus: { apple: "not_added", google: "not_added" },
  history: [],
  ...over,
});

describe("buildMetrics", () => {
  it("counts real members, tiers, wallets, ages and the ranking as before", () => {
    const metrics = buildMetrics([
      member({ id: "a", points: 50, tier: "Oro", walletStatus: { apple: "added", google: "not_added" }, birthYear: new Date().getFullYear() - 30 }),
      member({ id: "b", points: 90, tier: "Bronce" }),
    ]);

    assert.equal(metrics.totalMembers, 2);
    assert.equal(metrics.activeWalletMembers, 1);
    assert.deepEqual(metrics.membersByTier.map((t) => t.tier).sort(), ["Bronce", "Oro"]);
    assert.deepEqual(metrics.topClientsAllTime.map((item) => item.member.id), ["b", "a"]);
    assert.equal(metrics.membersByAge.find((range) => range.label === "25-34")?.count, 1);
  });

  it("drops test members from every figure, even when the list passed contains them", () => {
    const metrics = buildMetrics([
      member({ id: "real", points: 10, tier: "Bronce", walletStatus: { apple: "added", google: "not_added" } }),
      member({ id: "t1", isTest: true, points: 9_999, tier: "Oro", walletStatus: { apple: "added", google: "added" }, birthYear: new Date().getFullYear() - 30 }),
      member({ id: "t2", isTest: true, points: 500, tier: "Oro" }),
    ]);

    assert.equal(metrics.totalMembers, 1);
    assert.equal(metrics.activeWalletMembers, 1);
    assert.equal(metrics.totalTiers, 1);
    assert.deepEqual(metrics.membersByTier, [{ tier: "Bronce", count: 1 }]);
    assert.equal(metrics.leadingTier?.tier, "Bronce");
    assert.deepEqual(metrics.topClientsAllTime.map((item) => item.member.id), ["real"]);
    assert.ok(metrics.membersByAge.every((range) => range.count === 0));
  });

  it("a list of only test members gives an empty base", () => {
    const metrics = buildMetrics([member({ id: "t", isTest: true, points: 80 })]);

    assert.equal(metrics.totalMembers, 0);
    assert.equal(metrics.totalTiers, 0);
    assert.deepEqual(metrics.topClientsAllTime, []);
  });

  it("takes the total from the backend's real count when given, keeping the breakdowns from the rows", () => {
    const metrics = buildMetrics([member({ id: "a" }), member({ id: "t", isTest: true })], { totalMembers: 340 });

    assert.equal(metrics.totalMembers, 340);
    assert.deepEqual(metrics.membersByTier, [{ tier: "Bronce", count: 1 }]);
  });

  it("ignores an unusable real count and falls back to the real rows", () => {
    const rows = [member({ id: "a" }), member({ id: "b" })];

    assert.equal(buildMetrics(rows, { totalMembers: null }).totalMembers, 2);
    assert.equal(buildMetrics(rows, { totalMembers: -1 }).totalMembers, 2);
    assert.equal(buildMetrics(rows, {}).totalMembers, 2);
  });
});
