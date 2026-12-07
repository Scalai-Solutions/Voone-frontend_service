"use client";

import * as React from "react";
import { Copy, FlaskConical, WalletCards } from "lucide-react";

import { GooglePreviewNote } from "@/components/dashboard/google-preview-note";
import { QrCode } from "@/components/shared/qr-code";
import { Button } from "@/components/ui/button";
import { useAddMember } from "@/features/members/api/useAddMember";
import { ApiError, type StaffMemberPassResult } from "@/lib/api-client";
import { makeTestMember } from "@/lib/sandbox-ui";

/**
 * "Crear miembro de prueba": one click makes a made-up member in the test centre (a name, an
 * `@example.test` email nothing can be delivered to, and a Spanish mobile) through the same
 * staff route as a real sign-up, and shows the pass link and QR the response carries, so the
 * pass can be opened on a phone. Test mode only (the members screens mount it from the session).
 *
 * `nextNumber` is where the numbering starts (the members already there plus one); the component
 * never goes back below the last number it used, so two quick clicks cannot make the same member.
 * Null means the count is not known yet: the button waits, because a repeated number would answer
 * as the existing member (the backend answers a new member and an existing one identically) and
 * look like a success that created nothing. A gap left by a deleted member can repeat a NUMBER
 * (the display name), but never the email or phone: those carry a per-click seed.
 */
export function TestMemberCreator({ nextNumber }: { nextNumber: number | null }) {
  const lastUsed = React.useRef(0);
  const [issued, setIssued] = React.useState<StaffMemberPassResult | null>(null);
  const [copied, setCopied] = React.useState(false);
  const mutation = useAddMember({
    onSuccess: (result) => {
      setIssued(result);
      setCopied(false);
    },
  });

  const create = () => {
    if (nextNumber === null) return;

    const n = Math.max(nextNumber, lastUsed.current + 1);

    lastUsed.current = n;
    // A fresh seed per click: the email and phone must never match an existing member.
    mutation.mutate(makeTestMember(n, Date.now() * 1000 + Math.floor(Math.random() * 1000)));
  };

  const failure = mutation.error
    ? mutation.error instanceof ApiError && mutation.error.detail
      ? mutation.error.detail
      : "No se ha podido crear el miembro de prueba. Inténtalo de nuevo."
    : null;
  const passLink = issued?.wallet.addToWalletUrl ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" className="rounded-full bg-[#5b3fd1] px-5 py-3 text-white hover:bg-[#4a31b3]" disabled={mutation.isPending || nextNumber === null} onClick={create}>
          <FlaskConical className="mr-2 h-4 w-4" /> {mutation.isPending ? "Creando…" : "Crear miembro de prueba"}
        </Button>
        <p className="text-xs text-[#806d63]">Un cliente inventado, sin email real: sirve para probar tarjetas y puntos.</p>
      </div>

      {failure ? <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{failure}</p> : null}

      {issued ? (
        <section className="rounded-3xl border border-[#d8cdf5] bg-[#f6f3ff] p-5 text-[#2e2421]">
          <p className="flex items-center gap-2 text-sm font-semibold"><WalletCards className="h-4 w-4" /> Pase creado para {issued.member.name}</p>
          {passLink ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr] sm:items-center">
              <div className="mx-auto rounded-2xl border border-border bg-white p-3 sm:mx-0">
                <QrCode value={passLink} size={156} title="Enlace para añadir el pase de prueba a Wallet" />
              </div>
              <div className="space-y-3">
                <p className="text-sm text-[#806d63]">Escanea el QR con el móvil o copia el enlace para añadir el pase de prueba a Wallet.</p>
                <div className="break-all rounded-md bg-white p-3 text-xs text-[#806d63]">{passLink}</div>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() => void navigator.clipboard.writeText(passLink).then(() => setCopied(true), () => undefined)}
                >
                  <Copy className="mr-2 h-4 w-4" /> {copied ? "URL copiada" : "Copiar URL"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-3 rounded-md bg-destructive/10 p-3 text-sm text-destructive">No se ha podido generar el enlace del pase.</p>
          )}
          <GooglePreviewNote googlePreview={issued.wallet.googlePreview} className="mt-4 rounded-md bg-white p-3 text-xs text-[#5b3fd1]" />
        </section>
      ) : null}
    </div>
  );
}
