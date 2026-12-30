import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { PLAN_PRICES } from "./billing.ts";
import { NEUTRAL_PRICE_TEXT, paymentPagePrices } from "./payment-page.ts";

const fetched = (MONTH: number | null, YEAR: number | null) => ({ ok: true as const, prices: { MONTH, YEAR } });
const failed = (status?: number) => ({ ok: false as const, error: Object.assign(new Error("x"), { status }) });

describe("paymentPagePrices", () => {
  it("shows a standard clinic exactly as before, with the two-months note", () => {
    for (const result of [fetched(12900, 129000), fetched(null, null)]) {
      const page = paymentPagePrices(result);

      assert.deepEqual(page.MONTH, PLAN_PRICES.MONTH);
      assert.deepEqual(page.YEAR, PLAN_PRICES.YEAR);
      assert.equal(page.yearlyNote, true);
    }
  });

  it("shows a custom price and keeps the note only while the yearly price is ten months", () => {
    const both = paymentPagePrices(fetched(10000, 100000));

    assert.equal(both.MONTH?.base, "100 €");
    assert.equal(both.YEAR?.base, "1.000 €");
    assert.equal(both.yearlyNote, true);
  });

  it("drops the note for 50 EUR a month beside the standard yearly price", () => {
    for (const result of [fetched(5000, null), fetched(5000, 129000)]) {
      const page = paymentPagePrices(result);

      assert.equal(page.MONTH?.base, "50 €");
      assert.equal(page.YEAR?.base, "1.290 €");
      assert.equal(page.yearlyNote, false);
    }
  });

  it("drops the note for a custom yearly price that is not ten months of the standard monthly", () => {
    assert.equal(paymentPagePrices(fetched(null, 100000)).yearlyNote, false);
    assert.equal(paymentPagePrices(fetched(null, 129000)).yearlyNote, true);
  });

  it("treats a standard clinic whose link is unknown (404) like today", () => {
    const page = paymentPagePrices(failed(404));

    assert.deepEqual(page.MONTH, PLAN_PRICES.MONTH);
    assert.deepEqual(page.YEAR, PLAN_PRICES.YEAR);
    assert.equal(page.yearlyNote, true);
  });

  it("shows no figures when the amounts could not be read", () => {
    for (const result of [failed(429), failed(500), failed(), { ok: false as const, error: new DOMException("timeout", "TimeoutError") }]) {
      const page = paymentPagePrices(result);

      assert.equal(page.MONTH, null);
      assert.equal(page.YEAR, null);
      assert.equal(page.yearlyNote, false);
    }

    assert.equal(NEUTRAL_PRICE_TEXT, "El importe se muestra en el siguiente paso");
  });

  it("falls back to the standard text for an amount that is not a positive number", () => {
    assert.deepEqual(paymentPagePrices(fetched(0, -5)).MONTH, PLAN_PRICES.MONTH);
    assert.deepEqual(paymentPagePrices(fetched(Number.NaN, 129000)).MONTH, PLAN_PRICES.MONTH);
  });
});
