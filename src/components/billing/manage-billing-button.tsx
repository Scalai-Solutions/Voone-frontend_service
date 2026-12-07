"use client";

import * as React from "react";
import { CreditCard } from "lucide-react";

import { Button } from "@/components/ui/button";
import { adminRequest } from "@/lib/admin-request";

/** Owner-only: opens Stripe's customer portal, where the card, invoices and cancellation live. */
export function ManageBillingButton({ label = "Gestionar facturación" }: { label?: string }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);

    try {
      const { url } = await adminRequest<{ url: string }>("/api/staff/billing/portal", { method: "POST" });

      window.location.assign(url);
    } catch (caught) {
      setError(caught instanceof Error ? "No se ha podido abrir la facturación. Inténtalo de nuevo." : "Error inesperado.");
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={() => void open()}>
        {busy ? "Abriendo…" : label}
      </Button>
      {error ? <span role="alert" className="text-xs text-[#8e4d41]">{error}</span> : null}
    </span>
  );
}

/**
 * The owner's permanent way into the customer portal, as a line in the profile menu. The banner
 * only appears when a payment needs attention, so without this a centre that is up to date would
 * have no way to change its card, add SEPA, switch plan, read its invoices or cancel.
 */
export function BillingMenuItem({ className }: { className?: string }) {
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  const open = async () => {
    setBusy(true);
    setFailed(false);

    try {
      const { url } = await adminRequest<{ url: string }>("/api/staff/billing/portal", { method: "POST" });

      window.location.assign(url);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <button type="button" disabled={busy} onClick={() => void open()} className={className}>
      <CreditCard className="h-4 w-4" />
      {busy ? "Abriendo…" : failed ? "No se pudo abrir. Reintentar" : "Facturación"}
    </button>
  );
}
