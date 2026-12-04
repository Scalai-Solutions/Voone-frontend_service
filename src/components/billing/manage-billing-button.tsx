"use client";

import * as React from "react";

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
