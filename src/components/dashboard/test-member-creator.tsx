"use client";

import * as React from "react";
import { Copy, FlaskConical, WalletCards } from "lucide-react";

import { GooglePreviewNote } from "@/components/dashboard/google-preview-note";
import { QrCode } from "@/components/shared/qr-code";
import { TestBadge } from "@/components/shared/test-badge";
import { Button } from "@/components/ui/button";
import { useAddMember } from "@/features/members/api/useAddMember";
import { useStaffScope } from "@/features/members/staff-scope";
import { ApiError, type Member, type StaffMemberPassResult } from "@/lib/api-client";
import { referralNote, testMemberErrorMessage, testMemberOutcome } from "@/lib/member-kind";
import { normalizeSpanishMobile } from "@/lib/phone-es";

const EMPTY = { name: "", phone: "", email: "", birthDate: "", sex: "", referralCode: "" };

const fieldClass =
  "mt-1 h-10 w-full rounded-md border border-input bg-card px-3 text-sm font-normal outline-none focus:ring-2 focus:ring-ring";

/**
 * "Añadir miembro de prueba": name, phone and email (the tester's own, so the pass and the
 * messages reach them), with an optional birthday, sex and referral code. The member lives in the
 * real clinic next to real ones, behaves like any member, and never counts in a figure; the
 * result line carries the "Test" tag, the pass link and QR, and what became of a referral code.
 *
 * Offered to owner and manager only (the route answers 403 to reception; the parent decides) and
 * never in the Voone admin view of a clinic, where `useStaffScope().clinicId` is set and this
 * renders nothing.
 */
export function TestMemberCreator() {
  const scope = useStaffScope();
  const [values, setValues] = React.useState(EMPTY);
  const [problem, setProblem] = React.useState<string | null>(null);
  const [issued, setIssued] = React.useState<{
    result: StaffMemberPassResult;
    typedReferral: boolean;
  } | null>(null);
  const [copied, setCopied] = React.useState(false);
  const mutation = useAddMember();

  if (scope.clinicId) return null;

  const set = (patch: Partial<typeof values>) => {
    setValues((current) => ({ ...current, ...patch }));
    setProblem(null);
  };

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = values.name.trim();
    const phone = values.phone.trim();
    const email = values.email.trim();
    const birthDate = values.birthDate.trim();
    const referralCode = values.referralCode.trim();
    // The youngest date of birth accepted, in UTC like the backend's gate.
    const minBirth = new Date();

    minBirth.setUTCFullYear(minBirth.getUTCFullYear() - 16);

    if (!name) return setProblem("Escribe el nombre.");
    if (!phone || normalizeSpanishMobile(phone) === null) return setProblem("Introduce un móvil español válido.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setProblem("Introduce un email válido.");
    if (birthDate && birthDate > minBirth.toISOString().slice(0, 10)) {
      return setProblem("La persona tiene que tener al menos 16 años.");
    }

    setProblem(null);
    mutation.mutate(
      {
        name,
        phone,
        email,
        ...(birthDate ? { birthDate } : {}),
        ...(values.sex ? { sex: values.sex as NonNullable<Member["sex"]> } : {}),
        ...(referralCode ? { referralCode } : {}),
      },
      {
        onSuccess: (result) => {
          // A member the server did not flag as test is an error, not a success with a badge.
          const outcome = testMemberOutcome(result);

          if (outcome.kind === "not-test") return setProblem(outcome.message);

          setIssued({ result, typedReferral: referralCode !== "" });
          setCopied(false);
          setValues(EMPTY);
        },
        onError: (error) => setProblem(testMemberErrorMessage(error instanceof ApiError ? error : {})),
      },
    );
  }

  const outcome = issued ? testMemberOutcome(issued.result) : null;
  const passLink = issued?.result.wallet.addToWalletUrl ?? null;
  const referral = issued ? referralNote(issued.result.referral, issued.typedReferral) : null;

  return (
    <div className="space-y-4">
      <form onSubmit={submit} noValidate className="grid gap-3 rounded-3xl border border-[#d8cdf5] bg-white/80 p-5 text-[#2e2421]">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold"><FlaskConical className="h-4 w-4" /> Añadir miembro de prueba</p>
          <p className="mt-1 text-xs text-[#806d63]">
            Usa tu propio móvil y email: recibirás el pase y los mensajes como un cliente. Un miembro de prueba
            funciona igual que los demás, pero no cuenta en las cifras de tu centro.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Nombre
            <input value={values.name} onChange={(event) => set({ name: event.target.value })} autoComplete="off" className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Móvil
            <input inputMode="tel" value={values.phone} onChange={(event) => set({ phone: event.target.value })} placeholder="612 34 56 78" autoComplete="off" className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Email
            <input type="email" value={values.email} onChange={(event) => set({ email: event.target.value })} autoComplete="off" className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Código de referido <span className="text-xs font-normal text-[#806d63]">(opcional)</span>
            <input value={values.referralCode} onChange={(event) => set({ referralCode: event.target.value })} autoComplete="off" className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Fecha de nacimiento <span className="text-xs font-normal text-[#806d63]">(opcional)</span>
            <input type="date" value={values.birthDate} onChange={(event) => set({ birthDate: event.target.value })} className={fieldClass} />
          </label>
          <label className="text-sm font-semibold">
            Sexo <span className="text-xs font-normal text-[#806d63]">(opcional)</span>
            <select value={values.sex} onChange={(event) => set({ sex: event.target.value })} className={fieldClass}>
              <option value="">Sin indicar</option>
              <option value="mujer">Mujer</option>
              <option value="hombre">Hombre</option>
              <option value="otro">Otro</option>
              <option value="prefiero_no_decirlo">Prefiere no decirlo</option>
            </select>
          </label>
        </div>
        <div>
          <Button type="submit" className="rounded-full bg-[#5b3fd1] px-5 py-3 text-white hover:bg-[#4a31b3]" disabled={mutation.isPending}>
            <FlaskConical className="mr-2 h-4 w-4" /> {mutation.isPending ? "Creando…" : "Crear miembro de prueba"}
          </Button>
        </div>
        {problem ? <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{problem}</p> : null}
      </form>

      {issued ? (
        <section className="rounded-3xl border border-[#d8cdf5] bg-[#f6f3ff] p-5 text-[#2e2421]">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <WalletCards className="h-4 w-4" /> {outcome?.kind === "updated" ? `${issued.result.member.name}: ${outcome.message}` : outcome?.message}{" "}
            {outcome?.showTestBadge ? <TestBadge /> : null}
          </p>
          {referral ? <p role="status" className="mt-2 text-sm text-[#806d63]">{referral}</p> : null}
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
          <GooglePreviewNote googlePreview={issued.result.wallet.googlePreview} className="mt-4 rounded-md bg-white p-3 text-xs text-[#5b3fd1]" />
        </section>
      ) : null}
    </div>
  );
}
