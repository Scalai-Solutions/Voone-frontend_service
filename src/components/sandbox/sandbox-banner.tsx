"use client";

import * as React from "react";
import { FlaskConical, TriangleAlert, X } from "lucide-react";

import { runSandboxAction } from "@/components/sandbox/sandbox-actions";
import { SandboxConfirmDialog } from "@/components/sandbox/sandbox-confirm-dialog";
import { Button } from "@/components/ui/button";
import { MODE_LOOP_EVENT, readModeLoopError, readModeNotice } from "@/lib/sandbox-mode";
import { SANDBOX_ISOLATED_TEXT, bannerText } from "@/lib/sandbox-ui";

const sessionStorageOrNull = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

/**
 * The strip that says the page is in test mode ("Modo prueba") and carries Salir and Reiniciar.
 *
 * It is mounted on every dashboard page, in test mode or not, because the one-time notice left by
 * a mode-change reload and the loop error must show on a real page too: leaving test mode in
 * another tab reloads this one into the real centre, and the notice is how it explains itself.
 * On a real page it renders nothing unless there is such a message, and then only the message.
 *
 * The notice and the loop error are read from sessionStorage after mount (they are removed as
 * they are read). The loop error is also read when the fetch guard dispatches MODE_LOOP_EVENT,
 * because storage events never fire in the document that wrote the storage.
 *
 * Salir and Reiniciar end in a FULL page load of /dashboard (see sandbox-actions.ts).
 */
export function SandboxBanner({ sandbox, stale }: { sandbox: boolean; stale: boolean }) {
  const [notice, setNotice] = React.useState<string | null>(null);
  const [loopError, setLoopError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<"exit" | "reset" | null>(null);
  const [confirmingReset, setConfirmingReset] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const read = () => {
      const storage = sessionStorageOrNull();
      // Each read removes what it returns, so a value is only ever replaced by a newer one: a
      // second run (strict mode, the loop event) that finds nothing must keep what is shown.
      const nextNotice = readModeNotice(storage);
      const nextLoop = readModeLoopError(storage);

      if (nextNotice) setNotice(nextNotice);
      if (nextLoop) setLoopError(nextLoop);
    };

    read();
    window.addEventListener(MODE_LOOP_EVENT, read);

    return () => window.removeEventListener(MODE_LOOP_EVENT, read);
  }, []);

  const message = bannerText({ sandbox, stale, notice, loopError });

  if (!message) return null;

  const leave = async () => {
    setBusy("exit");
    setError(null);

    const failure = await runSandboxAction("exit");

    if (failure) {
      setError(failure.error);
      setBusy(null);
    }
  };

  const reset = async () => {
    setBusy("reset");
    setError(null);

    const failure = await runSandboxAction("reset");

    if (failure) {
      setError(failure.error);
      setBusy(null);
    }
  };

  // A real page only tells its message.
  if (!sandbox) {
    return (
      <section
        role={message.kind === "loop" ? "alert" : "status"}
        className={`mb-6 flex items-start justify-between gap-4 rounded-[22px] border px-5 py-4 text-sm ${
          message.kind === "loop" ? "border-[#e4b8ad] bg-[#fbe9e4] text-[#7a3a2e]" : "border-[#d8cdf5] bg-[#f1ecfd] text-[#3b2a8a]"
        }`}
      >
        <p>{message.text}</p>
      </section>
    );
  }

  const loop = message.kind === "loop";
  const stalePrompt = message.kind === "stale";

  return (
    <section
      role={loop ? "alert" : "status"}
      aria-label="Modo prueba"
      className="mb-6 overflow-hidden rounded-[22px] bg-[#2b1c6b] text-white shadow-[0_18px_40px_-26px_rgba(43,28,107,0.9)] ring-2 ring-[#f5c542]"
    >
      <div aria-hidden className="h-2 bg-[repeating-linear-gradient(135deg,#f5c542_0_12px,#2b1c6b_12px_24px)]" />
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="min-w-0 max-w-3xl">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#f5c542]">
            {loop ? <TriangleAlert className="h-4 w-4" /> : <FlaskConical className="h-4 w-4" />} Modo prueba
          </p>
          <h2 className="mt-1 text-lg font-semibold">{message.text}</h2>
          <p className="mt-1 text-sm text-[#d9d0ff]">{SANDBOX_ISOLATED_TEXT}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {loop ? null : (
            <>
          <Button
            type="button"
            className={`rounded-full ${stalePrompt ? "bg-[#f5c542] text-[#2b1c6b] hover:bg-[#ffd75e]" : "border border-white/40 bg-transparent text-white hover:bg-white/10"}`}
            disabled={busy !== null}
            onClick={() => {
              setError(null);
              setConfirmingReset(true);
            }}
          >
            Reiniciar
          </Button>
          <Button
            type="button"
            className="rounded-full bg-white text-[#2b1c6b] hover:bg-[#efeaff]"
            disabled={busy !== null}
            onClick={() => void leave()}
          >
            {busy === "exit" ? "Saliendo…" : "Salir"}
          </Button>
            </>
          )}
          {notice || loopError ? (
            <button
              type="button"
              aria-label="Cerrar aviso"
              className="rounded-full p-2 text-white/80 hover:bg-white/10"
              onClick={() => {
                setNotice(null);
                setLoopError(null);
              }}
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
      {error && !confirmingReset ? <p role="alert" className="border-t border-white/15 bg-[#fbe9e4] px-5 py-3 text-sm text-[#7a3a2e]">{error}</p> : null}

      {confirmingReset ? (
        <SandboxConfirmDialog
          title="Reiniciar el modo prueba"
          confirmLabel="Reiniciar"
          busyLabel="Reiniciando…"
          busy={busy === "reset"}
          error={error}
          onConfirm={() => void reset()}
          onCancel={() => setConfirmingReset(false)}
        >
          <p>Se borrarán todos los miembros y toda la actividad de prueba, y se volverá a copiar el programa actual de tu centro.</p>
          <p>Tu negocio real no se toca.</p>
        </SandboxConfirmDialog>
      ) : null}
    </section>
  );
}
