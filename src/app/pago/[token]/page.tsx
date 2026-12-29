import type { Metadata } from "next";

import { getBillingInvitePrices } from "@/lib/api-client";
import { PLAN_PRICES, type BillingInterval } from "@/lib/billing";
import { withVatCents } from "@/lib/billing-prices";
import { formatCents } from "@/lib/money";

/**
 * Where a clinic lands from a payment link a Voone admin sent it. The link is the only credential,
 * and this page knows nothing about the clinic: it offers the one plan at its two periods and
 * hands over to Stripe, which asks for the business name, tax ID and card.
 *
 * Unauthenticated and outside the (dashboard)/(admin) route groups, like /alta and /club.
 */
export const metadata: Metadata = {
  title: "Pago de la suscripción · Voone",
  robots: { index: false, follow: false },
};

const NOTICES: Record<string, string> = {
  invalid: "Este enlace de pago no es válido o ha caducado. Pide uno nuevo a Voone.",
  paid: "Este centro ya tiene el pago al día. No hace falta hacer nada más.",
  failed: "No hemos podido abrir el pago. Inténtalo de nuevo en unos minutos.",
};

const OPTIONS: Array<{ interval: BillingInterval; param: "month" | "year"; title: string; note?: string }> = [
  { interval: "MONTH", param: "month", title: "Mensual" },
  { interval: "YEAR", param: "year", title: "Anual", note: "Dos meses gratis" },
];

/**
 * The amounts to show for this link: the clinic's own price when it has one, else the standard
 * PLAN_PRICES text. Asked once per render and any failure is swallowed: the link's rate limit is
 * shared with the checkout, and Stripe, not this page, decides what is charged.
 */
async function pricesFor(token: string): Promise<Record<BillingInterval, { base: string; withVat: string; per: string }>> {
  const fetched = await getBillingInvitePrices(token).catch(() => null);

  const pick = (interval: BillingInterval) => {
    const cents = fetched?.[interval];

    return typeof cents === "number" && Number.isFinite(cents) && cents > 0
      ? { base: formatCents(cents), withVat: formatCents(withVatCents(cents)), per: PLAN_PRICES[interval].per }
      : PLAN_PRICES[interval];
  };

  return { MONTH: pick("MONTH"), YEAR: pick("YEAR") };
}

export default async function PaymentPage({ params, searchParams }: PageProps<"/pago/[token]">) {
  const { token } = await params;
  const { aviso } = (await searchParams) as { aviso?: string };
  const notice = aviso ? NOTICES[aviso] : undefined;
  const prices = await pricesFor(token);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 px-5 py-12">
      <header className="space-y-2 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#9f6b45]">Voone</p>
        <h1 className="text-3xl font-semibold text-[#35241f]">Activa la suscripción de tu centro</h1>
        <p className="text-[#6f5b52]">
          Un único plan, sin límites de tarjetas ni de envíos. Elige cómo prefieres pagar; podrás cambiarlo o cancelarlo cuando quieras.
        </p>
      </header>

      {notice ? (
        <p role="alert" className="rounded-2xl border border-[#e4c9bd] bg-[#fbeee8] px-4 py-3 text-sm text-[#8e4d41]">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {OPTIONS.map(({ interval, param, title, note }) => {
          const price = prices[interval];

          return (
            <section key={interval} className="flex flex-col gap-4 rounded-[26px] border border-[#ded2cb] bg-white/80 p-6">
              <div>
                <h2 className="text-lg font-semibold text-[#35241f]">{title}</h2>
                {note ? <p className="text-sm text-[#9f6b45]">{note}</p> : null}
              </div>
              <p className="text-4xl font-semibold text-[#35241f]">
                {price.base}
                <span className="ml-1 text-base font-normal text-[#6f5b52]">{price.per}</span>
              </p>
              <p className="text-sm text-[#6f5b52]">+ 21 % de IVA: {price.withVat} {price.per}</p>
              {/* A plain link, not next/link: following it creates the Stripe session, so it must never be prefetched. */}
              <a
                href={`/pago/${encodeURIComponent(token)}/ir?periodo=${param}`}
                className="mt-auto rounded-full bg-[#35241f] px-5 py-3 text-center text-sm font-semibold text-white hover:bg-[#4a332c]"
              >
                Continuar al pago
              </a>
            </section>
          );
        })}
      </div>

      <p className="text-center text-xs text-[#8a766c]">
        El pago se realiza en la plataforma segura de Stripe. Voone no guarda los datos de tu tarjeta.
      </p>
    </main>
  );
}
