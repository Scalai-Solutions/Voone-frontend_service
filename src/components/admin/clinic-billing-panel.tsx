"use client";

import * as React from "react";
import { CreditCard } from "lucide-react";

import { CopyLinkRow } from "@/components/admin/copy-link-row";
import { Button } from "@/components/ui/button";
import { adminRequest, jsonBody } from "@/lib/admin-request";
import {
  BILLING_INTERVAL_LABEL,
  billingStatusLabel,
  formatBillingDate,
  type BillingStatusView,
} from "@/lib/billing";

const dayOf = (iso: string | null): string => (iso ? iso.slice(0, 10) : "");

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

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      await work();
    } catch (caught) {
      setError(caught instanceof Error && "message" in caught ? String(caught.message) : "Error inesperado.");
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
          <p className="mt-1 text-sm text-[#806d63]">Lo que paga este centro a Voone: 129 € al mes o 1.290 € al año, más IVA.</p>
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

        {message ? <p role="status" className="text-sm text-[#5d7a4f]">{message}</p> : null}
        {error ? <p role="alert" className="text-sm text-[#8e4d41]">{error}</p> : null}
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
