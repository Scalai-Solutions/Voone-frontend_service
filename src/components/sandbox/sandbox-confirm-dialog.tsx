"use client";

import * as React from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";

/**
 * A small modal that asks before entering or resetting test mode. Rendered into `document.body`
 * through a portal, so it sits above the sticky header whichever element mounts it (the page
 * content is its own stacking context, and an ancestor with a backdrop filter would trap a fixed
 * child). It only mounts after a click, so `document` exists. Closed with Escape or the backdrop
 * unless the action is running.
 */
export function SandboxConfirmDialog({
  title,
  confirmLabel,
  busyLabel,
  busy,
  error,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children: React.ReactNode;
}) {
  const titleId = React.useId();

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) onCancel();
    };

    document.addEventListener("keydown", onKey);

    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[#1d1513]/70 p-5 backdrop-blur-sm"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md rounded-3xl bg-white p-6 text-[#2e2421] shadow-2xl">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#5b3fd1]">Modo prueba</p>
        <h2 id={titleId} className="mt-2 font-serif text-2xl font-semibold">{title}</h2>
        <div className="mt-3 space-y-2 text-sm leading-6 text-[#806d63]">{children}</div>
        {error ? <p role="alert" className="mt-4 rounded-xl bg-[#fbe9e4] px-4 py-3 text-sm text-[#7a3a2e]">{error}</p> : null}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button type="button" variant="outline" className="rounded-full" disabled={busy} onClick={onCancel}>Cancelar</Button>
          <Button type="button" className="rounded-full bg-[#5b3fd1] text-white hover:bg-[#4a31b3]" disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
