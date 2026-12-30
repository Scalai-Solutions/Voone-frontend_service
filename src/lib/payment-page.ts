/**
 * What the payment page shows for a link, from what the prices request returned. Pure, so the
 * cases are tested without rendering. Standard clinics see exactly the PLAN_PRICES text.
 */

import { PLAN_PRICES, type BillingInterval } from "./billing.ts";
import { formatPlanEuros, withVatCents } from "./billing-prices.ts";

export type ShownPrice = { base: string; withVat: string; per: string };

/** The result of asking the backend for a link's prices: its amounts, or why it failed. */
export type PricesResult =
  | { ok: true; prices: { MONTH: number | null; YEAR: number | null } | null | undefined }
  | { ok: false; error: unknown };

export type PaymentPagePrices = {
  /** A null price means "do not show figures": the amounts could not be read. */
  MONTH: ShownPrice | null;
  YEAR: ShownPrice | null;
  yearlyNote: boolean;
};

/** Shown in place of the figures when the request failed in a way that says nothing about the price. */
export const NEUTRAL_PRICE_TEXT = "El importe se muestra en el siguiente paso";

const STANDARD_CENTS: Record<BillingInterval, number> = { MONTH: 12900, YEAR: 129000 };

const validCents = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

const isNotFound = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as { status?: unknown }).status === 404;

export const paymentPagePrices = (result: PricesResult): PaymentPagePrices => {
  // A 404 means the link cannot check out anyway, so it keeps today's text. Any other failure (429,
  // 5xx, network, timeout) says nothing about the price, and the standard one could be wrong.
  if (!result.ok && !isNotFound(result.error)) return { MONTH: null, YEAR: null, yearlyNote: false };

  const fetched = result.ok ? result.prices : null;
  const cents = (interval: BillingInterval): number => {
    const own = fetched?.[interval];

    return validCents(own) ? own : STANDARD_CENTS[interval];
  };
  const show = (interval: BillingInterval): ShownPrice => {
    const own = fetched?.[interval];

    return validCents(own)
      ? { base: formatPlanEuros(own), withVat: formatPlanEuros(withVatCents(own)), per: PLAN_PRICES[interval].per }
      : PLAN_PRICES[interval];
  };

  return {
    MONTH: show("MONTH"),
    YEAR: show("YEAR"),
    // "Dos meses gratis" is true only while the year costs ten months.
    yearlyNote: cents("YEAR") === 10 * cents("MONTH"),
  };
};
