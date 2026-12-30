"use client";

import * as React from "react";
import { CreditCard } from "lucide-react";

import { CopyLinkRow } from "@/components/admin/copy-link-row";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api-client";
import { adminRequest, jsonBody } from "@/lib/admin-request";
import {
  BILLING_INTERVAL_LABEL,
  billingStatusLabel,
  formatBillingDate,
  type BillingStatusView,
} from "@/lib/billing";
import {
  applyFailureMessage,
  buildPricePatch,
  centsToEuroInput,
  formatPaymentDate,
  hasUnsavedPrices,
  type PriceInputs,
  type PriceView,
} from "@/lib/billing-prices";
import { formatCents } from "@/lib/money";

const dayOf = (iso: string | null): string => (iso ? iso.slice(0, 10) : "");

/** What each price field shows for a clinic's own price: its amount in euros, or empty when it has none. */
const inputsOf = (prices: PriceView | undefined): PriceInputs => ({
  MONTH: prices?.MONTH.customCents != null ? centsToEuroInput(prices.MONTH.customCents) : "",
  YEAR: prices?.YEAR.customCents != null ? centsToEuroInput(prices.YEAR.customCents) : "",
});

/**
 * What this centre pays Voone, for the admin: its status, the payment link to send, and, for a
 * centre that was live before billing existed, the date from which it must pay. Everything here
 * only reads Stripe's state through the backend; nothing changes a subscription from this screen.
 */
export function ClinicBillingPanel({
  clinicId,
  view,
  hasLiveProgramme,
}: {
  clinicId: string;
  view: BillingStatusView | null;
  hasLiveProgramme: boolean;
}) {
  const [link, setLink] = React.useState<string | null>(null);
  const [startsAt, setStartsAt] = React.useState(dayOf(view?.billingStartsAt ?? null));
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [prices, setPrices] = React.useState<PriceView | undefined>(view?.prices);
  const [priceText, setPriceText] = React.useState<PriceInputs>(() => inputsOf(view?.prices));
  const [savedText, setSavedText] = React.useState<PriceInputs>(() => inputsOf(view?.prices));

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      await work();
    } catch (caught) {
      setError(
        caught instanceof ApiError
          ? caught.detail?.trim() || "Error inesperado."
          : caught instanceof Error && caught.message
            ? caught.message
            : "Error inesperado.",
      );
    } finally {
      setBusy(false);
    }
  };

  const createLink = () =>
    run(async () => {
      const created = await adminRequest<{ url: string; expiresAt: string }>(
        `/api/admin/clinics/${encodeURIComponent(clinicId)}/billing/invites`,
        { method: "POST", ...jsonBody({ includesOnboarding: !hasLiveProgramme }) },
      );

      setLink(created.url);
      setMessage(`Enlace creado. Caduca el ${formatBillingDate(created.expiresAt)}. Cópialo ahora: no se puede volver a ver.`);
    });

  const saveStart = (value: string | null) =>
    run(async () => {
      await adminRequest(`/api/admin/clinics/${encodeURIComponent(clinicId)}/billing`, {
        method: "PATCH",
        ...jsonBody({ billingStartsAt: value ? new Date(`${value}T00:00:00.000Z`).toISOString() : null }),
      });
      setStartsAt(value ?? "");
      setMessage(value ? "Fecha de inicio de cobro guardada." : "Fecha de inicio de cobro quitada.");
    });

  const savePrices = (body: object, done: string, onlyInterval?: "MONTH" | "YEAR") =>
    run(async () => {
      const next = await adminRequest<PriceView>(`/api/admin/clinics/${encodeURIComponent(clinicId)}/billing/prices`, {
        method: "PATCH",
        ...jsonBody(body),
      });

      setPrices(next);
      setPriceText((current) =>
        onlyInterval ? { ...current, [onlyInterval]: inputsOf(next)[onlyInterval] } : inputsOf(next),
      );
      setSavedText(inputsOf(next));
      setMessage(done);
    });

  const submitPrices = () => {
    const patch = buildPricePatch(priceText, savedText);

    if (!patch.ok) {
      setMessage(null);
      setError(patch.message);
      return Promise.resolve();
    }

    return savePrices(patch.body, "Precios guardados. Los enlaces de pago (también los ya enviados) y las suscripciones nuevas usarán estos importes. La suscripción en marcha no cambia hasta que pulses «Aplicar a la suscripción actual».");
  };

  const clearPrice = (interval: "MONTH" | "YEAR") =>
    savePrices(
      interval === "MONTH" ? { monthlyCents: null } : { yearlyCents: null },
      `Precio ${interval === "MONTH" ? "mensual" : "anual"} propio quitado: se cobra el precio estándar.`,
      interval,
    );

  const unsavedPrices = hasUnsavedPrices(priceText, savedText);

  const applyPrices = () =>
    run(async () => {
      try {
        await adminRequest(`/api/admin/clinics/${encodeURIComponent(clinicId)}/billing/prices/apply`, { method: "POST" });
      } catch (caught) {
        // Only the missing-subscription code is explained here; any other failure keeps the backend's own message.
        const own = applyFailureMessage(caught);

        if (own) throw new Error(own);
        throw caught;
      }

      setMessage("Hecho. La suscripción actual pasa a los importes de este centro; se cobrarán desde la próxima renovación.");
    });

  if (!view?.enabled) {
    return (
      <div className="rounded-[26px] border border-[#ded2cb] bg-white/78 p-5">
        <h2 className="font-serif text-2xl font-semibold tracking-tight">Suscripción</h2>
        <p className="mt-1 text-sm text-[#806d63]">
          {view ? "Los cobros no están activados en este entorno." : "No se ha podido leer el estado de la suscripción."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[26px] border border-[#ded2cb] bg-white/78 p-5 shadow-[0_24px_70px_-50px_rgba(67,48,43,0.68)] backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#f1e2d6] text-[#704f40]">
          <CreditCard className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-serif text-2xl font-semibold tracking-tight">Suscripción</h2>
          <p className="mt-1 text-sm text-[#806d63]">
            {prices
              ? `Precio para suscripciones nuevas y enlaces de pago: ${formatCents(prices.MONTH.effectiveCents)} al mes o ${formatCents(prices.YEAR.effectiveCents)} al año, más IVA. La suscripción en marcha lo recibe al aplicarlo abajo.`
              : "Lo que paga este centro a Voone: 129 € al mes o 1.290 € al año, más IVA."}
          </p>
        </div>
      </div>

      <dl className="mt-5 grid gap-3 sm:grid-cols-3">
        <Fact label="Estado" value={billingStatusLabel(view.status)} />
        <Fact label="Periodicidad" value={view.interval ? BILLING_INTERVAL_LABEL[view.interval] : "—"} />
        <Fact label="Pagado hasta" value={view.currentPeriodEnd ? formatBillingDate(view.currentPeriodEnd) : "—"} />
      </dl>

      <div className="mt-5 space-y-3">
        {view.status === "PAST_DUE" ? (
          <p className="text-sm text-[#806d63]">
            Este centro ya tiene una suscripción con un pago fallido. No hace falta un enlace nuevo: debe actualizar su método de pago desde «Gestionar facturación» en su panel.
          </p>
        ) : null}

        {view.status === "NONE" || view.status === "CANCELED" ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" className="rounded-full" disabled={busy} onClick={() => void createLink()}>
              Enviar enlace de pago
            </Button>
            <span className="text-xs text-[#806d63]">
              {hasLiveProgramme ? "Solo pago." : "Pago y después activación del programa."} Crea un enlace nuevo cada vez; caduca en 14 días.
            </span>
          </div>
        ) : null}

        {link ? <CopyLinkRow label="Enlace de pago" value={link} /> : null}

        {hasLiveProgramme && view.status !== "ACTIVE" && view.status !== "PAST_DUE" ? (
          <div className="rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a47845]">Inicio de cobro</p>
            <p className="mt-1 text-xs text-[#806d63]">
              Este centro ya estaba en marcha. Hasta que fijes una fecha no se le cobra ni se le bloquea nada; desde esa fecha tiene 14 días para pagar.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
                className="rounded-xl border border-[#ded2cb] bg-white px-3 py-2 text-sm"
                aria-label="Fecha de inicio de cobro"
              />
              <Button type="button" variant="outline" className="rounded-full" disabled={busy || !startsAt} onClick={() => void saveStart(startsAt)}>
                Guardar fecha
              </Button>
              {view.billingStartsAt ? (
                <Button type="button" variant="ghost" className="rounded-full" disabled={busy} onClick={() => void saveStart(null)}>
                  Quitar fecha
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {prices ? (
          <div className="rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a47845]">Precio del centro</p>
            <p className="mt-1 text-xs text-[#806d63]">
              Importes antes de IVA. Sin precio propio: se cobra el precio estándar.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(["MONTH", "YEAR"] as const).map((interval) => {
                const global = prices[interval].globalCents;
                const label = interval === "MONTH" ? "Mensual" : "Anual";

                return (
                  <div key={interval} className="space-y-1">
                    <label className="text-xs font-semibold text-[#35241f]" htmlFor={`price-${interval}`}>
                      {label} (€, antes de IVA)
                    </label>
                    <input
                      id={`price-${interval}`}
                      type="text"
                      inputMode="decimal"
                      value={priceText[interval]}
                      onChange={(event) => setPriceText((current) => ({ ...current, [interval]: event.target.value }))}
                      placeholder={global != null ? centsToEuroInput(global) : "Precio estándar"}
                      className="w-full rounded-xl border border-[#ded2cb] bg-white px-3 py-2 text-sm"
                    />
                    {prices[interval].customCents != null ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-auto rounded-full px-2 py-1 text-xs"
                        disabled={busy}
                        onClick={() => void clearPrice(interval)}
                      >
                        Quitar precio propio
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={() => void submitPrices()}>
                Guardar precios
              </Button>
            </div>

            {view.status === "ACTIVE" || view.status === "PAST_DUE" ? (
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#e4d8d1] pt-4">
                <Button type="button" variant="outline" className="rounded-full" disabled={busy || unsavedPrices} onClick={() => void applyPrices()}>
                  Aplicar a la suscripción actual
                </Button>
                <span className="text-xs text-[#806d63]">
                  {unsavedPrices ? "Guarda los cambios antes de aplicar." : "El nuevo importe se cobra desde la próxima renovación."}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        {message ? <p role="status" className="text-sm text-[#5d7a4f]">{message}</p> : null}
        {error ? <p role="alert" className="text-sm text-[#8e4d41]">{error}</p> : null}

        {view.payments ? (
          <div className="rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a47845]">Pagos</p>
            {view.payments.length === 0 ? (
              <p className="mt-2 text-sm text-[#806d63]">Todavía no hay pagos.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs text-[#806d63]">
                      <th className="py-1 pr-4 font-semibold">Fecha</th>
                      <th className="py-1 pr-4 font-semibold">Nº de factura</th>
                      <th className="py-1 pr-4 font-semibold">Importe (con IVA)</th>
                      <th className="py-1 font-semibold">Factura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.payments.map((payment, index) => (
                      <tr key={`${payment.invoiceNumber ?? "sin-numero"}-${payment.paidAt}-${index}`} className="border-t border-[#e4d8d1]">
                        <td className="py-2 pr-4">{formatPaymentDate(payment.paidAt)}</td>
                        <td className="py-2 pr-4">{payment.invoiceNumber ?? "—"}</td>
                        <td className="py-2 pr-4">{formatCents(payment.amountPaidCents)}</td>
                        <td className="py-2">
                          {payment.hostedInvoiceUrl ? (
                            <a
                              href={payment.hostedInvoiceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[#704f40] underline"
                            >
                              Factura
                            </a>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[#e4d8d1] bg-[#fffaf6]/86 px-4 py-3">
      <dt className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#a47845]">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>
  );
}
