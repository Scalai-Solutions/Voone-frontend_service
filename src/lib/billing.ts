/**
 * What a clinic pays Voone, as the dashboard and the admin pages show it. Only presentation lives
 * here: whether a clinic may operate is decided by the backend's single rule, and this reads its answer.
 */

import type { PaymentRow, PriceView } from "./billing-prices.ts";

export type BillingStatus = "NONE" | "ACTIVE" | "PAST_DUE" | "CANCELED";
export type BillingInterval = "MONTH" | "YEAR";

export type BillingBanner =
  | { kind: "none" }
  | { kind: "payment_failed"; accessUntil: string }
  | { kind: "payment_required"; accessUntil?: string };

/** The backend's GET /clinics/:slug/billing. */
export interface BillingStatusView {
  /** False when billing is off in this environment: nothing is due and nothing is shown. */
  enabled: boolean;
  status: BillingStatus;
  interval: BillingInterval | null;
  currentPeriodEnd: string | null;
  billingStartsAt: string | null;
  allowed: boolean;
  banner: BillingBanner;
  /** Plan prices and collected payments: only on the admin's clinic billing view, and only when billing is on. */
  prices?: PriceView;
  payments?: PaymentRow[];
}

export interface BannerCopy {
  tone: "warning" | "danger";
  title: string;
  body: string;
}

const DATE = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "long",
  timeZone: "Europe/Madrid",
});

/** "24 de diciembre", read in Madrid: a deadline that is the 25th in Spain is not shown as the 24th. */
export const formatBillingDate = (iso: string): string => DATE.format(new Date(iso));

export const bannerCopy = (view: BillingStatusView): BannerCopy | null => {
  if (!view.enabled) return null;

  const { banner } = view;

  if (banner.kind === "payment_failed") {
    return {
      tone: "warning",
      title: "No hemos podido cobrar tu suscripción",
      body: `Actualiza tu método de pago antes del ${formatBillingDate(banner.accessUntil)} para que sigan funcionando las altas y las visitas nuevas. Todo lo demás sigue como siempre.`,
    };
  }

  if (banner.kind === "payment_required" && banner.accessUntil) {
    return {
      tone: "warning",
      title: "El pago de tu centro está pendiente",
      body: `Completa el pago antes del ${formatBillingDate(banner.accessUntil)}. Después se bloquearán las altas y las visitas nuevas.`,
    };
  }

  if (banner.kind === "payment_required") {
    return {
      tone: "danger",
      title: "Altas y visitas nuevas bloqueadas hasta regularizar el pago",
      body: "Los puntos de tus clientes están a salvo, y el QR y las tarjetas siguen funcionando. Regulariza el pago para volver a registrar altas y visitas.",
    };
  }

  return null;
};

export const billingStatusLabel = (status: BillingStatus): string =>
  ({
    ACTIVE: "Al día",
    PAST_DUE: "Pago fallido",
    CANCELED: "Cancelada",
    NONE: "Sin suscripción",
  })[status];

export const BILLING_INTERVAL_LABEL: Record<BillingInterval, string> = {
  MONTH: "Mensual",
  YEAR: "Anual",
};

/** The one plan. Shown on the payment page; Stripe, not this table, decides what is charged. */
export const PLAN_PRICES: Record<BillingInterval, { base: string; withVat: string; per: string }> = {
  MONTH: { base: "129 €", withVat: "156,09 €", per: "al mes" },
  YEAR: { base: "1.290 €", withVat: "1.560,90 €", per: "al año" },
};
