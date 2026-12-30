import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  applyFailureMessage,
  buildPricePatch,
  centsToEuroInput,
  euroInputToCents,
  formatPlanEuros,
  formatPaymentDate,
  hasUnsavedPrices,
  parsePricePatch,
  withVatCents,
} from "./billing-prices.ts";
import { PLAN_PRICES } from "./billing.ts";

describe("withVatCents", () => {
  it("adds 21% IVA to the monthly and yearly base prices", () => {
    assert.equal(withVatCents(12900), 15609);
    assert.equal(withVatCents(129000), 156090);
  });

  it("rounds to a whole cent", () => {
    assert.equal(withVatCents(1), 1);
    assert.equal(withVatCents(3), 4);
  });
});

describe("euroInputToCents", () => {
  it("reads whole euros, and a comma or a dot as the decimal separator", () => {
    assert.equal(euroInputToCents("129"), 12900);
    assert.equal(euroInputToCents("129,50"), 12950);
    assert.equal(euroInputToCents("129.50"), 12950);
    assert.equal(euroInputToCents("129.5"), 12950);
    assert.equal(euroInputToCents("  129,5 "), 12950);
  });

  it("is exact where floating point is not", () => {
    assert.equal(euroInputToCents("0,29"), 29);
    assert.equal(euroInputToCents("1.15"), 115);
  });

  it("is null for empty, zero, negative or non-numeric text", () => {
    assert.equal(euroInputToCents(""), null);
    assert.equal(euroInputToCents("   "), null);
    assert.equal(euroInputToCents("0"), null);
    assert.equal(euroInputToCents("0,00"), null);
    assert.equal(euroInputToCents("-5"), null);
    assert.equal(euroInputToCents("abc"), null);
    assert.equal(euroInputToCents("12a"), null);
  });

  it("is null for more than two decimals, so '1,234' is never read as a thousand", () => {
    assert.equal(euroInputToCents("1,234"), null);
    assert.equal(euroInputToCents("1.234"), null);
    assert.equal(euroInputToCents("1.234,50"), null);
    assert.equal(euroInputToCents("129,505"), null);
  });
});

describe("centsToEuroInput", () => {
  it("writes cents as an editable euro amount with a decimal comma", () => {
    assert.equal(centsToEuroInput(12950), "129,50");
    assert.equal(centsToEuroInput(12900), "129,00");
    assert.equal(centsToEuroInput(5), "0,05");
  });

  it("round-trips through euroInputToCents", () => {
    assert.equal(euroInputToCents(centsToEuroInput(12950)), 12950);
  });
});

describe("formatPaymentDate", () => {
  it("reads the date in Madrid: 23:30 UTC on 31 December is already 1 January there", () => {
    const text = formatPaymentDate("2026-12-31T23:30:00Z");
    assert.match(text, /^1 ene\.? 2027$/);
  });

  it("shows the day, a short month and the year", () => {
    assert.match(formatPaymentDate("2026-07-15T10:00:00Z"), /^15 jul\.? 2026$/);
  });
});

describe("buildPricePatch", () => {
  const saved = { MONTH: "", YEAR: "1000,00" };

  it("omits an untouched field and sends cents for a changed one", () => {
    assert.deepEqual(buildPricePatch({ MONTH: "99,5", YEAR: "1000,00" }, saved), { ok: true, body: { monthlyCents: 9950 } });
  });

  it("sends null for an emptied field", () => {
    assert.deepEqual(buildPricePatch({ MONTH: "", YEAR: " " }, saved), { ok: true, body: { yearlyCents: null } });
  });

  it("sends both when both changed", () => {
    assert.deepEqual(buildPricePatch({ MONTH: "50", YEAR: "500.00" }, saved), {
      ok: true,
      body: { monthlyCents: 5000, yearlyCents: 50000 },
    });
  });

  it("refuses text that is not an amount, zero, or out of range", () => {
    for (const bad of ["abc", "0", "1,234", "-5", "0,50", "10000,01"]) {
      assert.equal(buildPricePatch({ MONTH: bad, YEAR: "1000,00" }, saved).ok, false, bad);
    }
  });

  it("says so when nothing changed", () => {
    assert.deepEqual(buildPricePatch({ MONTH: "", YEAR: "1000,00" }, saved), { ok: false, message: "No hay cambios que guardar." });
  });
});

describe("parsePricePatch", () => {
  it("accepts integer cents and null, and copies only the two keys", () => {
    assert.deepEqual(parsePricePatch({ monthlyCents: 12900, yearlyCents: null }), {
      ok: true,
      value: { monthlyCents: 12900, yearlyCents: null },
    });
    assert.deepEqual(parsePricePatch({ yearlyCents: 100 }), { ok: true, value: { yearlyCents: 100 } });
  });

  it("refuses extra keys, empty bodies, non-integers, out of range and non-objects", () => {
    for (const bad of [
      {},
      { monthlyCents: 12900, other: 1 },
      { monthlyCents: 129.5 },
      { monthlyCents: "12900" },
      { monthlyCents: 99 },
      { yearlyCents: 1_000_001 },
      { monthlyCents: undefined },
      null,
      [],
      "x",
    ]) {
      assert.equal(parsePricePatch(bad).ok, false, JSON.stringify(bad));
    }
  });
});

describe("formatPlanEuros", () => {
  it("writes whole euros without decimals and others with a decimal comma", () => {
    assert.equal(formatPlanEuros(12900), "129 €");
    assert.equal(formatPlanEuros(15609), "156,09 €");
    assert.equal(formatPlanEuros(129000), "1.290 €");
    assert.equal(formatPlanEuros(156090), "1.560,90 €");
    assert.equal(formatPlanEuros(12950), "129,50 €");
  });

  it("matches the PLAN_PRICES fallback text exactly, so live and fallback never differ visibly", () => {
    assert.equal(formatPlanEuros(12900), PLAN_PRICES.MONTH.base);
    assert.equal(formatPlanEuros(withVatCents(12900)), PLAN_PRICES.MONTH.withVat);
    assert.equal(formatPlanEuros(129000), PLAN_PRICES.YEAR.base);
    assert.equal(formatPlanEuros(withVatCents(129000)), PLAN_PRICES.YEAR.withVat);
  });
});

describe("applyFailureMessage", () => {
  const failure = (status: number, code?: string, detail?: string) => Object.assign(new Error("x"), { status, code, detail });

  it("explains only the missing-subscription code, whatever the status", () => {
    assert.match(applyFailureMessage(failure(409, "BILLING_NO_SUBSCRIPTION")) ?? "", /no tiene una suscripci/);
  });

  it("leaves every other 409 to the backend's own message", () => {
    assert.equal(applyFailureMessage(failure(409, "BILLING_INTERVAL_MISMATCH", "otra periodicidad")), null);
    assert.equal(applyFailureMessage(failure(409, "BILLING_ALREADY_ACTIVE")), null);
    assert.equal(applyFailureMessage(failure(409)), null);
  });

  it("ignores things that are not API errors", () => {
    assert.equal(applyFailureMessage(new Error("boom")), null);
    assert.equal(applyFailureMessage("BILLING_NO_SUBSCRIPTION"), null);
    assert.equal(applyFailureMessage(null), null);
  });
});

describe("hasUnsavedPrices", () => {
  const saved = { MONTH: "50,00", YEAR: "" };

  it("is false while nothing was edited, ignoring surrounding spaces", () => {
    assert.equal(hasUnsavedPrices(saved, saved), false);
    assert.equal(hasUnsavedPrices({ MONTH: " 50,00 ", YEAR: "" }, saved), false);
  });

  it("is true when either field differs from what was saved", () => {
    assert.equal(hasUnsavedPrices({ MONTH: "60", YEAR: "" }, saved), true);
    assert.equal(hasUnsavedPrices({ MONTH: "50,00", YEAR: "500" }, saved), true);
    assert.equal(hasUnsavedPrices({ MONTH: "", YEAR: "" }, saved), true);
  });
});
