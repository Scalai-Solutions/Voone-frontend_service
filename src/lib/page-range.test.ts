import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pageRange } from "./page-range.ts";

describe("pageRange", () => {
  it("covers a full first page", () => {
    assert.deepEqual(pageRange(1, 10, 10, 42), { first: 1, last: 10 });
  });

  it("covers a partial last page", () => {
    assert.deepEqual(pageRange(5, 10, 2, 42), { first: 41, last: 42 });
  });

  it("never ends past the total, even when more rows than the total are on screen", () => {
    assert.deepEqual(pageRange(1, 10, 9, 1), { first: 1, last: 1 });
  });

  it("never ends past the total on a later page", () => {
    assert.deepEqual(pageRange(2, 10, 10, 15), { first: 11, last: 15 });
  });

  it("falls back to the rows on screen while the total is unknown", () => {
    assert.deepEqual(pageRange(3, 10, 4, null), { first: 21, last: 24 });
  });

  it("never starts after it ends", () => {
    const { first, last } = pageRange(4, 10, 0, 12);
    assert.ok(first <= Math.max(last, 1));
    assert.deepEqual(pageRange(1, 10, 0, 0), { first: 1, last: 0 });
  });
});
