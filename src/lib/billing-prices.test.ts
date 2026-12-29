import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { centsToEuroInput, euroInputToCents, formatPaymentDate, withVatCents } from "./billing-prices.ts";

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
