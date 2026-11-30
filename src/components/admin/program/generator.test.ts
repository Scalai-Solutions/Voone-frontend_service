import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { offersSwap } from "./swap-offer.ts";
import {
  DEFAULT_FIRST_MILESTONE,
  FIRST_MILESTONE_CHOICES,
  asksFirstMilestone,
  isNewGenerator,
  isPending,
} from "./generator.ts";

/**
 * What the admin screen does differently for a programme the tier algorithm built: its shape is the
 * algorithm's, so the controls that would change it are withheld; only the gift at each reward can
 * change, and a step with no gift yet is marked and chosen from the catalogue.
 */
describe("the generator of a programme", () => {
  it("is the new one only when the backend says so", () => {
    assert.equal(isNewGenerator({ generator: "v2" }), true);
    assert.equal(isNewGenerator({ generator: "v1" }), false);
    // An older backend sends no generator at all: the old engine.
    assert.equal(isNewGenerator({}), false);
  });

  it("knows which steps have no gift chosen", () => {
    assert.equal(isPending({ pendingMilestones: [12, 13] }, 12), true);
    assert.equal(isPending({ pendingMilestones: [12, 13] }, 14), false);
    assert.equal(isPending({}, 12), false);
  });
});

describe("the first-milestone question", () => {
  it("is asked only when the programme will be built by the new generator", () => {
    assert.equal(asksFirstMilestone({ generator: "v2" }), true);
    assert.equal(asksFirstMilestone({ generator: "v1" }), false);
    assert.equal(asksFirstMilestone({}), false);
    assert.equal(asksFirstMilestone(undefined), false);
  });

  it("offers exactly the two distances the backend accepts, 1.25 by default", () => {
    assert.deepEqual(
      FIRST_MILESTONE_CHOICES.map((choice) => choice.value),
      [1, 1.25],
    );
    assert.equal(DEFAULT_FIRST_MILESTONE, 1.25);
    assert.ok(
      FIRST_MILESTONE_CHOICES.every((choice) => choice.label.length > 0),
    );
  });
});

describe("offering 'Cambiar' on a row", () => {
  it("is unchanged for the old engine: a reward or a perk can be changed", () => {
    assert.equal(offersSwap({ hasReward: true, canSwap: true }), true);
    assert.equal(
      offersSwap({ hasReward: false, hasPerk: true, canSwap: true }),
      true,
    );
    assert.equal(
      offersSwap({ hasReward: false, hasPerk: false, canSwap: true }),
      false,
    );
    assert.equal(offersSwap({ hasReward: true, canSwap: false }), false);
  });

  it("on a new-generator programme is offered for a reward or an undecided step, never a perk", () => {
    const locked = { locked: true, canSwap: true };

    assert.equal(offersSwap({ ...locked, hasReward: true }), true);
    assert.equal(
      offersSwap({ ...locked, hasReward: false, pending: true }),
      true,
    );
    assert.equal(
      offersSwap({ ...locked, hasReward: false, hasPerk: true }),
      false,
    );
    assert.equal(
      offersSwap({ locked: true, hasReward: true, canSwap: false }),
      false,
    );
  });
});
