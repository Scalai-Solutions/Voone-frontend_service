"use client";

import * as React from "react";

import { SandboxConfirmDialog } from "@/components/sandbox/sandbox-confirm-dialog";
import { runSandboxAction } from "@/components/sandbox/sandbox-actions";

/** Asks before entering test mode, then enters it and loads the dashboard in full. */
export function SandboxEnterDialog({ onClose }: { onClose: () => void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const enter = async () => {
    setBusy(true);
    setError(null);

    const failure = await runSandboxAction("enter");

    // On success the page is being replaced: stay busy so nothing can be clicked twice.
    if (failure) {
      setError(failure.error);
      setBusy(false);
    }
  };

  return (
    <SandboxConfirmDialog
      title="Entrar en modo prueba"
      confirmLabel="Entrar en modo prueba"
      busyLabel="Entrando…"
      busy={busy}
      error={error}
      onConfirm={() => void enter()}
      onCancel={onClose}
    >
      <p>Una copia de tu centro, sin clientes reales: nada de lo que hagas afecta a tu negocio.</p>
      <p>Podrás crear miembros de prueba, sumar puntos y probar tu programa. No se envía ningún email ni se toca ninguna tarjeta real. Puedes salir cuando quieras.</p>
    </SandboxConfirmDialog>
  );
}
