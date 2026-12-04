import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { bannerCopy, billingStatusLabel, type BillingStatusView } from "./billing.ts";

const view = (over: Partial<BillingStatusView>): BillingStatusView => ({
  enabled: true,
  status: "ACTIVE",
  interval: "MONTH",
  currentPeriodEnd: null,
  billingStartsAt: null,
  allowed: true,
  banner: { kind: "none" },
  ...over,
});

describe("bannerCopy", () => {
  it("says nothing for a clinic that is fine", () => {
    assert.equal(bannerCopy(view({})), null);
  });

  it("says nothing when billing is off, whatever the banner", () => {
    assert.equal(bannerCopy(view({ enabled: false, banner: { kind: "payment_required" } })), null);
  });

  it("warns, with the date, when a payment failed and access still runs", () => {
    const copy = bannerCopy(
      view({ status: "PAST_DUE", banner: { kind: "payment_failed", accessUntil: "2026-12-24T10:00:00.000Z" } }),
    );

    assert.equal(copy?.tone, "warning");
    assert.match(copy?.title ?? "", /cobrar/);
    assert.match(copy?.body ?? "", /24 de diciembre/);
  });

  it("warns with a deadline when payment is required but access still runs", () => {
    const copy = bannerCopy(
      view({
        status: "NONE",
        banner: { kind: "payment_required", accessUntil: "2027-01-05T10:00:00.000Z" },
      }),
    );

    assert.equal(copy?.tone, "warning");
    assert.match(copy?.body ?? "", /5 de enero/);
  });

  it("is firm, and reassuring about members' points, once access has stopped", () => {
    const copy = bannerCopy(view({ allowed: false, status: "CANCELED", banner: { kind: "payment_required" } }));

    assert.equal(copy?.tone, "danger");
    assert.match(copy?.body ?? "", /puntos/);
    assert.match(copy?.body ?? "", /QR/);
  });

  it("reads the date in Madrid, not UTC", () => {
    // 23:30 UTC on the 24th is already the 25th in Spain.
    const copy = bannerCopy(
      view({ banner: { kind: "payment_failed", accessUntil: "2026-12-24T23:30:00.000Z" } }),
    );

    assert.match(copy?.body ?? "", /25 de diciembre/);
  });
});

describe("billingStatusLabel", () => {
  it("names each status in Spanish", () => {
    assert.equal(billingStatusLabel("ACTIVE"), "Al día");
    assert.equal(billingStatusLabel("PAST_DUE"), "Pago fallido");
    assert.equal(billingStatusLabel("CANCELED"), "Cancelada");
    assert.equal(billingStatusLabel("NONE"), "Sin suscripción");
  });
});
