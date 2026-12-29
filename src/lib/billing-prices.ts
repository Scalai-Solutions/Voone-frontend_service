/**
 * What a clinic pays Voone, in euros and cents: the plan prices the admin sets and the payments
 * Stripe collected. Pure helpers only. Amounts are integer cents, EUR; a price the admin sets is
 * before IVA, and a payment's amount includes it.
 */

/** One plan interval's price: the global default, a clinic's own amount if set, and what is charged. */
export type PriceView = Record<
  "MONTH" | "YEAR",
  { globalCents: number | null; customCents: number | null; effectiveCents: number | null }
>;

/** One collected payment, from the backend's GET /v1/admin/clinics/:id/billing. */
export type PaymentRow = {
  invoiceNumber: string | null;
  /** What the clinic paid, including IVA. */
  amountPaidCents: number;
  /** The IVA part of amountPaidCents. */
  taxCents: number;
  currency: string;
  paidAt: string;
  hostedInvoiceUrl: string | null;
};

/** A price with the 21% IVA Stripe adds on top of it, rounded to a whole cent. */
export const withVatCents = (baseCents: number): number => Math.round(baseCents * 1.21);

/** Up to two decimals, comma or dot as the separator, no thousands separators and no sign. */
const EURO_INPUT = /^(\d+)(?:[.,](\d{1,2}))?$/;

/**
 * What the admin typed, as cents: "129", "129,50" or "129.50". Null when it is empty, zero, not a
 * plain amount or has more than two decimals: "1,234" is ambiguous (a thousand or 1.234 euros),
 * so it is refused rather than guessed. Read from the digits, never through floating point.
 */
export const euroInputToCents = (text: string): number | null => {
  const match = EURO_INPUT.exec(text.trim());
  if (!match) return null;

  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));

  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
};

/** Cents as an amount to edit in a text field: "129,50". */
export const centsToEuroInput = (cents: number): string => {
  const whole = Math.trunc(cents / 100);
  const fraction = String(Math.abs(cents % 100)).padStart(2, "0");

  return `${whole},${fraction}`;
};

const PAYMENT_DATE = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Europe/Madrid",
});

/** "1 ene 2027", read in Madrid: a payment at 23:30 UTC on 31 December is a 1 January payment. */
export const formatPaymentDate = (iso: string): string => PAYMENT_DATE.format(new Date(iso));
