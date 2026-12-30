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

/** The two interval fields of a price change; a key that is absent is left as it is, null clears it. */
export type PricePatch = { monthlyCents?: number | null; yearlyCents?: number | null };

export type PriceInputs = Record<"MONTH" | "YEAR", string>;

const PRICE_BOUNDS = { min: 100, max: 1_000_000 };

const isPriceCents = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= PRICE_BOUNDS.min &&
  value <= PRICE_BOUNDS.max;

/**
 * Validates a browser's price change before the proxy forwards it: only monthlyCents / yearlyCents,
 * each a whole number of cents in the backend's range or null, and at least one of them. Returns a
 * fresh object so nothing the browser sent but these two keys reaches the backend.
 */
export const parsePricePatch = (
  raw: unknown,
): { ok: true; value: PricePatch } | { ok: false; message: string } => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false, message: "Envía un objeto con monthlyCents y/o yearlyCents." };
  }

  const record = raw as Record<string, unknown>;
  const extra = Object.keys(record).find((key) => key !== "monthlyCents" && key !== "yearlyCents");

  if (extra) return { ok: false, message: `Campo no permitido: ${extra}.` };

  const value: PricePatch = {};

  for (const key of ["monthlyCents", "yearlyCents"] as const) {
    if (!(key in record)) continue;

    const entry = record[key];

    if (entry !== null && !isPriceCents(entry)) {
      return { ok: false, message: `${key} debe ser un importe entero en céntimos (1,00 a 10.000,00 €) o null.` };
    }

    value[key] = entry as number | null;
  }

  return "monthlyCents" in value || "yearlyCents" in value
    ? { ok: true, value }
    : { ok: false, message: "Indica al menos un precio." };
};

/**
 * The PATCH body for what the admin typed. `saved` is the text each field showed when it was last
 * loaded or saved: a field still equal to it is untouched (key omitted), an emptied one clears the
 * price (null), anything else must be a plain euro amount.
 */
export const buildPricePatch = (
  typed: PriceInputs,
  saved: PriceInputs,
): { ok: true; body: PricePatch } | { ok: false; message: string } => {
  const body: PricePatch = {};
  const fields = [
    ["MONTH", "monthlyCents", "mensual"],
    ["YEAR", "yearlyCents", "anual"],
  ] as const;

  for (const [interval, key, label] of fields) {
    const text = typed[interval].trim();

    if (text === saved[interval].trim()) continue;

    if (text === "") {
      body[key] = null;
      continue;
    }

    const cents = euroInputToCents(text);

    if (cents === null || !isPriceCents(cents)) {
      return {
        ok: false,
        message: `El precio ${label} no es válido: escribe un importe entre 1,00 y 10.000,00 €, con coma o punto para los céntimos.`,
      };
    }

    body[key] = cents;
  }

  return "monthlyCents" in body || "yearlyCents" in body
    ? { ok: true, body }
    : { ok: false, message: "No hay cambios que guardar." };
};

const PLAN_EUROS_WHOLE = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0, useGrouping: "always" });
const PLAN_EUROS_CENTS = new Intl.NumberFormat("es-ES", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: "always",
});

/**
 * A plan price as the payment page has always written it: "129 €", "1.290 €", "156,09 €",
 * "1.560,90 €". Whole euros have no decimals, the thousands dot is always there, and any
 * non-breaking space Intl emits becomes a plain space, so this equals the PLAN_PRICES text.
 */
export const formatPlanEuros = (cents: number): string => {
  const euros = cents / 100;
  const text = cents % 100 === 0 ? PLAN_EUROS_WHOLE.format(euros) : PLAN_EUROS_CENTS.format(euros);

  return `${text} €`.replace(/[\u00a0\u202f]/g, " ");
};

/** What the admin sees when "apply" finds no subscription to update. */
export const NO_SUBSCRIPTION_MESSAGE =
  "Este centro no tiene una suscripción activa ni con pago pendiente, así que no hay nada que actualizar.";

/**
 * The text for a failed "apply" that the panel writes itself: only the backend's missing-subscription
 * code. Any other failure, including other 409s such as a billing interval that has not caught up
 * yet, returns null so the panel shows the backend's own Spanish message.
 */
export const applyFailureMessage = (error: unknown): string | null =>
  typeof error === "object" && error !== null && (error as { code?: unknown }).code === "BILLING_NO_SUBSCRIPTION"
    ? NO_SUBSCRIPTION_MESSAGE
    : null;

/** True while a price field shows something other than what was last loaded or saved. */
export const hasUnsavedPrices = (typed: PriceInputs, saved: PriceInputs): boolean =>
  typed.MONTH.trim() !== saved.MONTH.trim() || typed.YEAR.trim() !== saved.YEAR.trim();
