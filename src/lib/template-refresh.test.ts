import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { POLL_EVERY_MS, nextRefreshPoll } from "./template-refresh.ts";

const status = (over: Partial<{ at: string; cardsAtSave: number; syncedSince: number; failedSince: number }> = {}) => ({
  eligible: 10,
  lastChange: { at: over.at ?? "2026-12-29T10:00:00.000Z", by: null, cardsAtSave: over.cardsAtSave ?? 10 },
  syncedSince: over.syncedSince ?? 0,
  failedSince: over.failedSince ?? 0,
});

const NOW = 1_000;
const polling = { until: NOW + 60_000, previousChangeAt: "2026-12-01T00:00:00.000Z" };

describe("nextRefreshPoll", () => {
  it("does not poll without a save or after the window closed", () => {
    assert.equal(nextRefreshPoll(null, status(), NOW), false);
    assert.equal(nextRefreshPoll({ ...polling, until: NOW }, status(), NOW), false);
  });

  it("keeps polling while real cards are still outstanding", () => {
    assert.equal(nextRefreshPoll(polling, status({ cardsAtSave: 10, syncedSince: 6, failedSince: 1 }), NOW), POLL_EVERY_MS);
  });

  it("stops when synced plus failed real cards reach the real count saved with the change", () => {
    assert.equal(nextRefreshPoll(polling, status({ cardsAtSave: 10, syncedSince: 8, failedSince: 2 }), NOW), false);
  });

  it("stops at once for a clinic whose only cards are test cards (nothing real was counted)", () => {
    assert.equal(nextRefreshPoll(polling, status({ cardsAtSave: 0, syncedSince: 0, failedSince: 0 }), NOW), false);
  });

  it("keeps polling while the answer is still the previous change or has not arrived", () => {
    assert.equal(nextRefreshPoll(polling, status({ at: polling.previousChangeAt, cardsAtSave: 0 }), NOW), POLL_EVERY_MS);
    assert.equal(nextRefreshPoll(polling, undefined, NOW), POLL_EVERY_MS);
  });
});
